import { parseCatalogue, type AuditInput, type AuditRow } from "./audit";
import type { AuditCooldown } from "./audit-runner";
import { auditRedesignPrefix } from "./audit-redesigns";
import { gradeBands } from "./engine/grade";

export const savedAuditPrefix = "packgrade:audit:v1:";

type AuditRecord = { name: string; savedAt: string; rows: AuditRow[]; cooldown?: AuditCooldown };
export type SavedAudit = AuditRecord & { id: string; entries: AuditInput[] };
type ScenarioRecord = { name: string; savedAt: string; fixes: string[] };
export type SavedScenario = ScenarioRecord & { id: string };

export const implementationStatuses = {
  planned: "Planned",
  in_progress: "In progress",
  implemented: "Implemented",
} as const;
export type ImplementationStatus = keyof typeof implementationStatuses;

export function scenarioPrefix(auditId: string) {
  return `packgrade:scenario:v1:${encodeURIComponent(auditId)}:`;
}

export function scenarioStatusPrefix(scenarioId: string) {
  return `${scenarioId}:implementation:`;
}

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
      const { cooldown } = record;
      saved.push({ id: key, name: record.name, savedAt: record.savedAt, entries, rows: record.rows,
        cooldown: isFiniteNumber(cooldown?.nextLiveLookup) && isFiniteNumber(cooldown?.retryAt) ? cooldown : undefined });
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
    }
  }
  return saved.sort((first, second) => second.savedAt.localeCompare(first.savedAt));
}

export function storeAudit(storage: Storage, name: string, entries: AuditInput[], rows: AuditRow[], cooldown?: AuditCooldown): SavedAudit {
  const id = savedAuditPrefix + crypto.randomUUID();
  const savedAt = new Date().toISOString();
  storage.setItem(id, JSON.stringify({ name, savedAt, catalogue: formatCatalogue(entries), rows, cooldown }));
  return { id, name, savedAt, entries, rows, cooldown };
}

export function readSavedScenarios(storage: Storage, auditId: string) {
  const prefix = scenarioPrefix(auditId);
  const scenarios: SavedScenario[] = [];
  if (storage.getItem(auditId) === null) return scenarios;

  for (const id of Object.keys(storage)) {
    if (!id.startsWith(prefix) || id.includes(":", prefix.length)) continue;
    try {
      const record = JSON.parse(storage.getItem(id) ?? "null") as ScenarioRecord | null;
      if (record && typeof record.name === "string" && Number.isFinite(Date.parse(record.savedAt))
          && Array.isArray(record.fixes) && record.fixes.length && record.fixes.every((fix) => typeof fix === "string")) {
        scenarios.push({ id, name: record.name, savedAt: record.savedAt, fixes: record.fixes });
      }
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
    }
  }
  return scenarios.sort((first, second) => second.savedAt.localeCompare(first.savedAt));
}

export function storeScenario(storage: Storage, auditId: string, name: string, selected: ReadonlySet<string>): SavedScenario {
  if (storage.getItem(auditId) === null) throw new Error("The saved audit is unavailable.");
  const id = scenarioPrefix(auditId) + crypto.randomUUID();
  const record = { name, savedAt: new Date().toISOString(), fixes: [...selected] };
  storage.setItem(id, JSON.stringify(record));
  // Another tab can remove the audit while this tab is writing the scenario.
  if (storage.getItem(auditId) === null) {
    storage.removeItem(id);
    throw new Error("The saved audit is unavailable.");
  }
  return { id, ...record };
}

export function readScenarioStatuses(storage: Storage, scenarioId: string) {
  const prefix = scenarioStatusPrefix(scenarioId);
  const statuses = new Map<string, ImplementationStatus>();
  for (const key of Object.keys(storage)) {
    if (!key.startsWith(prefix)) continue;
    const status = storage.getItem(key);
    if (status && Object.hasOwn(implementationStatuses, status)) {
      statuses.set(key.slice(prefix.length), status as ImplementationStatus);
    }
  }
  return statuses;
}

export function storeScenarioStatus(storage: Storage, scenarioId: string, code: string, status: ImplementationStatus | "") {
  if (storage.getItem(scenarioId) === null) throw new Error("The saved scenario is unavailable.");
  const key = scenarioStatusPrefix(scenarioId) + code;
  if (status) storage.setItem(key, status);
  else storage.removeItem(key);
  if (storage.getItem(scenarioId) === null) {
    storage.removeItem(key);
    throw new Error("The saved scenario is unavailable.");
  }
}

export function removeSavedScenario(storage: Storage, scenarioId: string) {
  storage.removeItem(scenarioId);
  const prefix = scenarioStatusPrefix(scenarioId);
  for (const key of Object.keys(storage)) {
    if (key.startsWith(prefix)) storage.removeItem(key);
  }
}

export function removeSavedAudit(storage: Storage, auditId: string) {
  storage.removeItem(auditId);
  const scenarios = scenarioPrefix(auditId);
  const redesigns = auditRedesignPrefix(auditId);
  for (const id of Object.keys(storage)) {
    if (id.startsWith(scenarios) || id.startsWith(redesigns)) storage.removeItem(id);
  }
}
