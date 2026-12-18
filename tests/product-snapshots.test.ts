import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as audit } from "../app/api/audit/route";
import { GET as product } from "../app/api/product/[code]/route";
import { auditCsv, type AuditRow } from "../lib/audit";
import { gradePack } from "../lib/engine/grade";
import { LookupError, lookupProduct } from "../lib/off/client";
import { lookupPack } from "../lib/pack-lookup";
import { findProductSnapshot, savedReports } from "../lib/product-snapshots";

vi.mock("../lib/off/client", async (importOriginal) => ({
  ...await importOriginal<typeof import("../lib/off/client")>(),
  lookupProduct: vi.fn(),
}));

const read = vi.mocked(lookupProduct);
const code = "3017620422003";

beforeEach(() => {
  read.mockReset();
});

describe("saved Open Food Facts reports", () => {
  it("contains three dated and gradeable records", () => {
    expect(savedReports).toHaveLength(3);
    for (const { code, capturedAt } of savedReports) {
      const snapshot = findProductSnapshot(code);
      if (!snapshot) throw new Error(`Missing backup for ${code}`);
      expect(Number.isFinite(Date.parse(capturedAt))).toBe(true);
      expect(gradePack(snapshot.product).grade).not.toBeNull();
    }
  });

  it("prefers successful live data even if a backup has more packaging details", async () => {
    const saved = findProductSnapshot(code);
    if (!saved) throw new Error("Missing Nutella backup");
    read.mockResolvedValue({ ...saved.product, name: "Live product name", parts: [] });
    const report = await lookupPack(code);
    expect(report).toMatchObject({ name: "Live product name", source: "open-food-facts", pack: { parts: [] } });
    expect(report?.capturedAt).toBeUndefined();
  });

  it.each(["unavailable", "limited"] as const)("falls back when the live lookup is %s", async (kind) => {
    read.mockRejectedValue(new LookupError(kind));
    const saved = findProductSnapshot(code);
    const report = await lookupPack(code);
    expect(read).toHaveBeenCalledWith(code);
    expect(report).toMatchObject({
      code,
      source: "snapshot",
      name: saved?.product.name,
      capturedAt: saved?.capturedAt,
      pack: { parts: saved?.product.parts },
    });
  });

  it("preserves upstream not-found results for saved barcodes", async () => {
    read.mockResolvedValue(null);
    await expect(lookupPack(code)).resolves.toBeNull();
    const response = await product(new Request("http://localhost/api/product"), { params: Promise.resolve({ code }) });
    expect(response.status).toBe(404);
  });

  it("passes through downtime for barcodes without a snapshot", async () => {
    read.mockRejectedValue(new LookupError("unavailable"));
    await expect(lookupPack("98765432109876")).rejects.toMatchObject({ status: 503 });
  });

  it("does not hide configuration or unexpected errors", async () => {
    read.mockRejectedValueOnce(new LookupError("unconfigured")).mockRejectedValueOnce(new Error("Unexpected failure"));
    await expect(lookupPack(code)).rejects.toMatchObject({ kind: "unconfigured" });
    await expect(lookupPack(code)).rejects.toThrow("Unexpected failure");
  });

  it("leaves demos available without a live lookup", async () => {
    await expect(lookupPack("demo-water")).resolves.toMatchObject({ source: "demo" });
    expect(read).not.toHaveBeenCalled();
  });

  it("includes the date and source on the product API response", async () => {
    read.mockRejectedValue(new LookupError("unavailable"));
    const saved = findProductSnapshot(code);
    if (!saved) throw new Error("Missing Nutella backup");
    const response = await product(new Request("http://localhost/api/product"), { params: Promise.resolve({ code }) });
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toMatchObject({
      product: { code, source: "snapshot", capturedAt: saved.capturedAt },
      report: { grade: gradePack(saved.product).grade },
    });
  });

  it("preserves the date in audit rows and CSV exports", async () => {
    read.mockRejectedValue(new LookupError("limited", 30));
    const response = await audit(new Request("http://localhost/api/audit", {
      method: "POST", body: JSON.stringify({ codes: [code] }),
    }));
    expect(response.status).toBe(200);
    const row: AuditRow = JSON.parse(await response.text());
    expect(row).toMatchObject({ code, status: "graded", capturedAt: findProductSnapshot(code)?.capturedAt, retryAfter: 30 });
    const csv = auditCsv([row], new Map([[code, 1_000]]));
    expect(csv).toContain('"snapshot_captured_at"');
    expect(csv).toContain(`"${row.capturedAt}"`);
  });

  it("reports the cooldown for an unsaved product that could not be graded", async () => {
    read.mockRejectedValue(new LookupError("limited", 30));
    const missing = "98765432109876";
    const response = await audit(new Request("http://localhost/api/audit", {
      method: "POST", body: JSON.stringify({ codes: [missing] }),
    }));
    expect(JSON.parse(await response.text())).toMatchObject({ code: missing, status: "unavailable", retryAfter: 30 });
  });
});
