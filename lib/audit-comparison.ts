import { annualTonnes, type AuditInput, type AuditRow } from "./audit";
import { formatCsv } from "./csv";
import { gradeBands } from "./engine/grade";
import type { SavedAudit } from "./saved-audits";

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
  const annual = { matched: 0, before: 0, after: 0, volumeChange: 0, packagingChange: 0 };

  const products = [...new Set([...after.keys(), ...before.keys()])].map((code) => {
    const baseline = before.get(code);
    const followUp = after.get(code);
    const change = gradeChange(baseline, followUp);
    if (change === "improved" || change === "declined" || change === "unchanged") grades[change]++;

    let tonnesChange = null;
    if (baseline?.tonnes != null && followUp?.tonnes != null
      && baseline.row?.status === "graded" && followUp.row?.status === "graded"
      && baseline.unitsPerYear !== null && followUp.unitsPerYear !== null) {
      annual.matched++;
      annual.before += baseline.tonnes;
      annual.after += followUp.tonnes;
      tonnesChange = followUp.tonnes - baseline.tonnes;
      // Apply volume first, then compare packaging at the follow-up volume.
      const weightAtFollowUpVolume = annualTonnes(baseline.row.beforeGrams, followUp.unitsPerYear) ?? 0;
      annual.volumeChange += weightAtFollowUpVolume - baseline.tonnes;
      annual.packagingChange += followUp.tonnes - weightAtFollowUpVolume;
    }
    const name = followUp?.row?.name ?? baseline?.row?.name ?? null;
    return { code, name, baseline, followUp, change, tonnesChange };
  });

  return { products, grades, annual };
}

const auditColumns = [
  "audit", "saved_at", "status", "grade", "recyclable_share_percent", "units_per_year",
  "non_recyclable_g_per_pack", "matched_non_recyclable_tonnes_per_year", "snapshot_captured_at",
];

function auditCells(audit: SavedAudit, product: AuditComparisonProduct | undefined, matched: boolean) {
  const row = product?.row;
  const grade = row?.status === "graded" ? row : null;
  return [
    audit.name, audit.savedAt, row?.status ?? (product ? "unchecked" : "outside-catalogue"),
    grade?.grade ?? null, grade?.score ?? null, product?.unitsPerYear ?? null, grade?.beforeGrams ?? null,
    matched ? product?.tonnes ?? null : null, row?.capturedAt ?? null,
  ];
}

export function auditComparisonCsv(baseline: SavedAudit, followUp: SavedAudit) {
  const header = [
    "barcode", "product", "grade_change",
    ...auditColumns.map((column) => `baseline_${column}`),
    ...auditColumns.map((column) => `follow_up_${column}`),
    "non_recyclable_tonnes_per_year_change",
  ];
  const { products } = compareAudits(baseline, followUp);
  return formatCsv([header, ...products.map((product) => [
    product.code, product.name, product.change,
    ...auditCells(baseline, product.baseline, product.tonnesChange !== null),
    ...auditCells(followUp, product.followUp, product.tonnesChange !== null),
    product.tonnesChange,
  ])]);
}
