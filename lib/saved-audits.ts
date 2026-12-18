import { parseCatalogue, type AuditInput, type AuditRow } from "./audit";
import { gradeBands } from "./engine/grade";

export const savedAuditPrefix = "packgrade:audit:v1:";

type AuditRecord = { name: string; savedAt: string; rows: AuditRow[] };
export type SavedAudit = AuditRecord & { id: string; entries: AuditInput[] };

export function formatCatalogue(entries: readonly AuditInput[]) {
  return entries.map(({ code, unitsPerYear }) => unitsPerYear === null ? code : `${code},${unitsPerYear}`).join("\n");
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function savedRowMatches(row: AuditRow | null, code: string | undefined) {
  if (!row || !code || row.code !== code) return false;
  if (row.capturedAt !== undefined && !Number.isFinite(Date.parse(row.capturedAt))) return false;
  if (row.status === "graded") {
    return typeof row.name === "string" && gradeBands.some(({ grade }) => grade === row.grade)
      && [row.score, row.beforeGrams, row.afterGrams].every(isFiniteNumber)
      && Array.isArray(row.changes) && row.changes.every((change) => typeof change === "string");
  }
  return ["no-data", "not-found", "unavailable"].includes(row.status) && typeof row.message === "string"
    && (row.name === undefined || typeof row.name === "string");
}

export function readSavedAudits(storage: Storage) {
  const saved: SavedAudit[] = [];
  for (const key of Object.keys(storage)) {
    if (!key.startsWith(savedAuditPrefix)) continue;
    try {
      const record = JSON.parse(storage.getItem(key) ?? "null") as (AuditRecord & { catalogue: string }) | null;
      if (!record || typeof record.name !== "string" || !Number.isFinite(Date.parse(record.savedAt))
          || typeof record.catalogue !== "string" || !Array.isArray(record.rows) || !record.rows.length) continue;

      const { entries } = parseCatalogue(record.catalogue);
      if (!entries || !record.rows.every((row, index) => savedRowMatches(row, entries[index]?.code))) continue;
      saved.push({ id: key, name: record.name, savedAt: record.savedAt, entries, rows: record.rows });
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
    }
  }
  return saved.sort((first, second) => second.savedAt.localeCompare(first.savedAt));
}

export function storeAudit(storage: Storage, name: string, entries: AuditInput[], rows: AuditRow[]): SavedAudit {
  const id = savedAuditPrefix + crypto.randomUUID();
  const savedAt = new Date().toISOString();
  storage.setItem(id, JSON.stringify({ name, savedAt, catalogue: formatCatalogue(entries), rows }));
  return { id, name, savedAt, entries, rows };
}
