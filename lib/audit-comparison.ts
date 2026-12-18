import { annualTonnes, type AuditInput, type AuditRow } from "./audit";
import { gradeBands } from "./engine/grade";

type Catalogue = { entries: readonly AuditInput[]; rows: readonly AuditRow[] };
type GradeChange = "added" | "removed" | "unavailable" | "unchanged" | "improved" | "declined";
export type AuditComparisonProduct = { row?: AuditRow; unitsPerYear: number | null; tonnes: number | null };

function indexProducts({ entries, rows }: Catalogue): Map<string, AuditComparisonProduct> {
  const rowsByCode = new Map(rows.map((row) => [row.code, row]));
  return new Map(entries.map(({ code, unitsPerYear }) => {
    const row = rowsByCode.get(code);
    const tonnes = row?.status === "graded" ? annualTonnes(row.beforeGrams, unitsPerYear) : null;
    return [code, { row, unitsPerYear, tonnes }];
  }));
}

function gradeChange(baseline?: AuditComparisonProduct, followUp?: AuditComparisonProduct): GradeChange {
  if (!baseline) return "added";
  if (!followUp) return "removed";
  const fromRow = baseline.row;
  const toRow = followUp.row;
  if (fromRow?.status !== "graded" || toRow?.status !== "graded") return "unavailable";

  const from = gradeBands.findIndex(({ grade }) => grade === fromRow.grade);
  const to = gradeBands.findIndex(({ grade }) => grade === toRow.grade);
  if (from === to) return "unchanged";
  return to < from ? "improved" : "declined";
}

export function compareAudits(baseline: Catalogue, followUp: Catalogue) {
  const before = indexProducts(baseline);
  const after = indexProducts(followUp);
  const grades = { improved: 0, declined: 0, unchanged: 0 };
  const annual = { matched: 0, before: 0, after: 0 };

  const products = [...new Set([...after.keys(), ...before.keys()])].map((code) => {
    const baseline = before.get(code);
    const followUp = after.get(code);
    const change = gradeChange(baseline, followUp);
    if (change === "improved" || change === "declined" || change === "unchanged") grades[change]++;

    let tonnesChange = null;
    if (baseline?.tonnes != null && followUp?.tonnes != null) {
      annual.matched++;
      annual.before += baseline.tonnes;
      annual.after += followUp.tonnes;
      tonnesChange = followUp.tonnes - baseline.tonnes;
    }
    return { code, baseline, followUp, change, tonnesChange };
  });

  return { products, grades, annual };
}
