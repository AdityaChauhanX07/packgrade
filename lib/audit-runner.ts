import type { AuditInput, AuditRow } from "./audit";
import { parseBarcode, productLookupInterval } from "./off/barcode";

async function waitUntil(deadline: number, signal: AbortSignal) {
  signal.throwIfAborted();
  while (deadline > Date.now()) {
    await new Promise<void>((resolve, reject) => {
      const cancel = () => {
        clearTimeout(timer);
        reject(signal.reason);
      };
      const timer = setTimeout(() => {
        signal.removeEventListener("abort", cancel);
        resolve();
      }, Math.min(deadline - Date.now(), 2_147_483_647));
      signal.addEventListener("abort", cancel, { once: true });
    });
  }
  signal.throwIfAborted();
}

async function lookupCode(code: string, signal: AbortSignal): Promise<AuditRow> {
  // One barcode per request keeps the catalogue length independent of the function timeout.
  const response = await fetch("/api/audit", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ codes: [code] }),
    signal,
  });
  if (!response.ok) throw new Error("Audit request failed");
  return JSON.parse(await response.text());
}

type Options = {
  signal: AbortSignal;
  onRow: (row: AuditRow) => void;
  onWait: (seconds: number | null) => void;
};

export type AuditCooldown = { nextLiveLookup: number; retryAt: number };

export function completedAuditRows(rows: readonly AuditRow[]) {
  const last = rows.at(-1);
  // Some saved runs recorded the throttled barcode as the final row.
  return last?.status === "unavailable" && last.retryAfter ? rows.length - 1 : rows.length;
}

export function createAuditRunner(lookup = lookupCode) {
  let nextLiveLookup = 0;
  let retryAt = 0;

  async function read(code: string, { signal, onWait }: Options) {
    signal.throwIfAborted();
    if (!parseBarcode(code)) return lookup(code, signal);

    const deadline = Math.max(nextLiveLookup, retryAt);
    if (retryAt > Date.now()) onWait(Math.ceil((deadline - Date.now()) / 1000));
    await waitUntil(deadline, signal);
    onWait(null);

    try {
      const row = await lookup(code, signal);
      if (row.retryAfter) retryAt = Date.now() + row.retryAfter * 1000;
      return row;
    } finally {
      nextLiveLookup = Date.now() + productLookupInterval;
    }
  }

  async function run(entries: readonly AuditInput[], options: Options) {
    for (const { code } of entries) {
      let row = await read(code, options);
      if (row.status === "unavailable" && row.retryAfter) row = await read(code, options);
      options.signal.throwIfAborted();
      if (row.status === "unavailable" && row.retryAfter) return "paused";
      options.onRow(row);
    }
    return "finished";
  }

  return {
    run,
    getCooldown: () => Math.max(nextLiveLookup, retryAt) > Date.now() ? { nextLiveLookup, retryAt } : undefined,
    restoreCooldown(cooldown?: AuditCooldown) {
      if (!cooldown) return;
      nextLiveLookup = Math.max(nextLiveLookup, cooldown.nextLiveLookup);
      retryAt = Math.max(retryAt, cooldown.retryAt);
    },
  };
}
