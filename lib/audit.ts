import { gradeBands, type Grade, type GradeReport } from "./engine/grade";
import { parsePackCode } from "./pack-code";

export const auditLimit = 20;

export type AuditInput = { code: string; unitsPerYear: number | null };
export type AuditRow = (
  | {
    code: string;
    name: string;
    status: "graded";
    grade: Grade;
    score: number;
    beforeGrams: number;
    afterGrams: number;
    confidence: GradeReport["confidence"]["level"];
    changes: string[];
  }
  | { code: string; name?: string; status: "no-data" | "not-found" | "unavailable"; message: string }
) & { capturedAt?: string };

function* catalogueRows(source: string) {
  const csv = source.replace(/^\uFEFF/, "");
  const cell = /(?: *"((?:[^"]|"")*)" *|([^",\t\r\n]*))([,\t]|\r\n?|\n|$)/y;
  let line = 1;

  do {
    const offset = cell.lastIndex;
    const start = line;
    const cells: string[] = [];
    for (;;) {
      const match = cell.exec(csv);
      if (!match) {
        yield { line: start };
        return;
      }
      const [, quoted, plain, separator] = match;
      cells.push((quoted === undefined ? plain : quoted.replaceAll('""', '"')).trim());
      if (quoted) line += (quoted.match(/\r\n?|\n/g) ?? []).length;
      if (separator !== "," && separator !== "\t") break;
    }
    if (csv.slice(offset, cell.lastIndex).trim()) yield { line: start, cells };
    line++;
  } while (cell.lastIndex < csv.length);
}

export function parseCatalogue(source: string): { entries: AuditInput[]; error?: never } | { error: string; entries?: never } {
  const entries: AuditInput[] = [];
  const seen = new Set<string>();
  let barcodeColumn = 0;
  let unitsColumn = 1;
  let columns = 2;
  let firstRow = true;

  for (const { line, cells } of catalogueRows(source)) {
    if (!cells) return { error: `Line ${line} has an invalid quoted field.` };
    if (firstRow) {
      firstRow = false;
      const labels = cells.map((cell) => cell.toLowerCase());
      const barcode = labels.indexOf("barcode");
      if (barcode !== -1) {
        barcodeColumn = barcode;
        unitsColumn = labels.indexOf("units_per_year");
        columns = cells.length;
        if (columns > 1 && unitsColumn === -1) return { error: "Use units_per_year as the yearly units column header." };
        continue;
      }
    }

    const code = parsePackCode(cells[barcodeColumn] ?? "");
    if (!code || cells.length > columns) return { error: `Line ${line} needs a barcode or demo code and optional yearly units.` };
    if (seen.has(code)) return { error: `Barcode ${code} appears more than once.` };

    const units = cells[unitsColumn];
    const unitsPerYear = units ? Number(units) : null;
    if (unitsPerYear !== null && (!/^\d+$/.test(units) || !Number.isSafeInteger(unitsPerYear))) {
      return { error: `Line ${line} needs a whole number of yearly units, zero or more.` };
    }

    entries.push({ code, unitsPerYear });
    seen.add(code);
    if (entries.length > auditLimit) return { error: `Enter up to ${auditLimit} barcodes per audit.` };
  }

  return entries.length ? { entries } : { error: "Enter at least one barcode." };
}

export function annualTonnes(grams: number, unitsPerYear: number | null | undefined) {
  return unitsPerYear == null ? null : grams * unitsPerYear / 1_000_000;
}

export function rankAuditActions(rows: readonly AuditRow[], units: ReadonlyMap<string, number | null>) {
  return rows.flatMap((row) => {
    if (row.status !== "graded" || !row.changes.length) return [];
    const avoidedTonnes = annualTonnes(row.beforeGrams - row.afterGrams, units.get(row.code));
    return avoidedTonnes !== null && avoidedTonnes > 0 ? [{ ...row, avoidedTonnes }] : [];
  }).sort((first, second) => second.avoidedTonnes - first.avoidedTonnes);
}

export function summariseAudit(rows: readonly AuditRow[], units: ReadonlyMap<string, number | null>) {
  const grades = { A: 0, B: 0, C: 0, D: 0, E: 0 };
  let graded = 0;
  let belowC = 0;
  let withVolumes = 0;
  let beforeTonnes = 0;
  let afterTonnes = 0;

  for (const row of rows) {
    if (row.status !== "graded") continue;
    grades[row.grade]++;
    graded++;
    if (row.score < gradeBands[2].minimum) belowC++;
    const volume = units.get(row.code);
    if (volume == null) continue;
    withVolumes++;
    beforeTonnes += annualTonnes(row.beforeGrams, volume) ?? 0;
    afterTonnes += annualTonnes(row.afterGrams, volume) ?? 0;
  }
  return { grades, graded, belowC, withVolumes, beforeTonnes, afterTonnes };
}

function csvCell(value: string | number | null) {
  if (value === null) return "";
  if (typeof value === "number") return String(value);
  const safe = /^\s*[=+@-]/.test(value) ? "'" + value : value;
  return '"' + safe.replaceAll('"', '""') + '"';
}

export function auditCsv(rows: readonly AuditRow[], units: ReadonlyMap<string, number | null>) {
  const records = rows.map((row) => {
    const volume = units.get(row.code) ?? null;
    return row.status === "graded" ? [
      row.code, row.name, row.status, volume, row.grade, row.score, row.beforeGrams, row.afterGrams,
      annualTonnes(row.beforeGrams, volume), annualTonnes(row.afterGrams, volume), null,
      row.confidence, annualTonnes(row.beforeGrams - row.afterGrams, volume), row.changes.join(" | "), row.capturedAt ?? null,
    ] : [row.code, row.name ?? null, row.status, volume, null, null, null, null, null, null, row.message, null, null, null, row.capturedAt ?? null];
  });
  const header = [
    "barcode", "product", "status", "units_per_year", "grade", "recyclable_share_percent",
    "non_recyclable_g_per_pack", "non_recyclable_g_after_drop_ins", "tonnes_per_year", "tonnes_after_drop_ins", "note",
    "confidence", "estimated_tonnes_avoided_per_year", "suggested_drop_ins", "snapshot_captured_at",
  ];
  return [header, ...records].map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
