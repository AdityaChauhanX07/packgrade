import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuditRow } from "../lib/audit";
import { completedAuditRows, createAuditRunner } from "../lib/audit-runner";

function fixture() {
  const attempts: { code: string; time: number }[] = [];
  const reply = vi.fn(async (code: string): Promise<AuditRow> => ({ code, status: "not-found", message: "Barcode not found." }));
  const runner = createAuditRunner(async (code, signal) => {
    attempts.push({ code, time: Date.now() });
    signal.throwIfAborted();
    return reply(code);
  });
  const onRow = vi.fn<(row: AuditRow) => void>();
  const onWait = vi.fn<(seconds: number | null) => void>();
  const controller = new AbortController();
  return {
    start: (codes: string[]) => runner.run(codes.map((code) => ({ code, unitsPerYear: null })), { signal: controller.signal, onRow, onWait }),
    attempts, reply, onRow, onWait, controller, runner,
  };
}

describe("catalogue lookups", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("checks all 50 in order with five seconds between live requests", async () => {
    const { start, attempts, onRow } = fixture();
    const codes = Array.from({ length: 50 }, (_, index) => String(700000 + index));
    const task = start(codes);
    await vi.advanceTimersByTimeAsync(49 * 5_000);
    await expect(task).resolves.toBe("finished");
    expect(attempts.map(({ code }) => code)).toEqual(codes);
    expect(onRow).toHaveBeenCalledTimes(50);
    expect(attempts.slice(1).map(({ time }, index) => time - attempts[index].time)).toEqual(Array(49).fill(5_000));
  });

  it("waits for the reported cooldown and retries the same barcode once", async () => {
    const { start, attempts, reply, onRow, onWait } = fixture();
    reply.mockResolvedValueOnce({ code: "700000", status: "unavailable", message: "Busy", retryAfter: 12 });
    const task = start(["700000", "700001"]);
    await vi.advanceTimersByTimeAsync(11_999);
    expect(attempts.map(({ code }) => code)).toEqual(["700000"]);
    expect(onRow).not.toHaveBeenCalled();
    expect(onWait).toHaveBeenCalledWith(12);
    await vi.advanceTimersByTimeAsync(5_001);
    await expect(task).resolves.toBe("finished");
    expect(attempts.map(({ code }) => code)).toEqual(["700000", "700000", "700001"]);
    expect(onRow.mock.calls.map(([row]) => row.status)).toEqual(["not-found", "not-found"]);
  });

  it("keeps a snapshot row and checks demos while the live service cools down", async () => {
    const { start, attempts, reply, onRow } = fixture();
    reply.mockResolvedValueOnce({ code: "700000", name: "Saved pack", status: "no-data",
      message: "No packaging data to grade.", capturedAt: "2026-12-18T06:00:00Z", retryAfter: 12 });
    const task = start(["700000", "demo-water", "700001"]);
    await vi.advanceTimersByTimeAsync(0);
    expect(attempts.map(({ code }) => code)).toEqual(["700000", "demo-water"]);
    expect(onRow).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(12_000);
    await expect(task).resolves.toBe("finished");
    expect(attempts.map(({ code }) => code)).toEqual(["700000", "demo-water", "700001"]);
  });

  it("pauses at the second throttle and honours the saved cooldown on resume", async () => {
    const { start, attempts, reply, onRow, runner } = fixture();
    const busy = { code: "700001", status: "unavailable", message: "Busy", retryAfter: 10 } as const;
    reply.mockImplementationOnce(async (code) => ({ code, status: "not-found", message: "Barcode not found." }))
      .mockResolvedValueOnce(busy).mockResolvedValueOnce(busy);
    const task = start(["700000", "700001", "700002"]);
    await vi.advanceTimersByTimeAsync(15_000);
    await expect(task).resolves.toBe("paused");
    expect(attempts.map(({ code }) => code)).toEqual(["700000", "700001", "700001"]);
    expect(onRow).toHaveBeenCalledTimes(1);

    const reopened = fixture();
    reopened.runner.restoreCooldown(runner.getCooldown());
    const resume = reopened.start(["700001", "700002"]);
    await vi.advanceTimersByTimeAsync(9_999);
    expect(reopened.attempts).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(5_001);
    await expect(resume).resolves.toBe("finished");
    expect(reopened.attempts.map(({ code }) => code)).toEqual(["700001", "700002"]);
  });

  it("stops waiting immediately and keeps the existing rows", async () => {
    const { start, attempts, onRow, controller } = fixture();
    const task = start(["700000", "700001"]);
    const aborted = expect(task).rejects.toMatchObject({ name: "AbortError" });
    await vi.advanceTimersByTimeAsync(0);
    controller.abort();
    await aborted;
    await vi.advanceTimersByTimeAsync(5_000);
    expect(attempts.map(({ code }) => code)).toEqual(["700000"]);
    expect(onRow).toHaveBeenCalledTimes(1);
  });
});

it("reopens older runs at the last barcode if its row was throttled", () => {
  const completed: AuditRow = { code: "700000", status: "not-found", message: "Barcode not found." };
  const throttled: AuditRow = { code: "700001", status: "unavailable", message: "Busy", retryAfter: 10 };
  expect(completedAuditRows([completed, throttled])).toBe(1);
  expect(completedAuditRows([completed])).toBe(1);
  expect(completedAuditRows([])).toBe(0);
});
