import { annualTonnes, type AuditFixPlan, type AuditRow } from "./audit";
import { applySwaps } from "./engine/fixes";
import { gradePack } from "./engine/grade";

function usablePlan(plan: AuditFixPlan | undefined): plan is AuditFixPlan {
  const parts = plan?.pack?.parts;
  return Array.isArray(parts) && parts.every((part) => part && typeof part === "object")
    && Array.isArray(plan?.swaps) && plan.swaps.length > 0
    && plan.swaps.every((swap) => swap && Number.isSafeInteger(swap.partIndex) && parts[swap.partIndex]
      && typeof swap.label === "string" && typeof swap.material === "string")
    && new Set(plan.swaps.map(({ partIndex }) => partIndex)).size === plan.swaps.length;
}

export function auditScenarios(rows: readonly AuditRow[], units: ReadonlyMap<string, number | null>) {
  return rows.flatMap((row) => {
    if (row.status !== "graded" || !row.changes.length) return [];
    const plan = usablePlan(row.fixPlan) ? row.fixPlan : null;
    const options = plan ? plan.swaps.map(({ partIndex, label }) => ({ key: `${row.code}:${partIndex}`, label, partIndex }))
      : [{ key: `${row.code}:all`, label: "Apply saved fixes", partIndex: null }];
    const volume = units.get(row.code) ?? null;
    const potential = annualTonnes(row.beforeGrams - row.afterGrams, volume);
    return [{ row, plan, options, volume, potential }];
  }).sort((first, second) => (second.potential ?? 0) - (first.potential ?? 0));
}

export type AuditScenario = ReturnType<typeof auditScenarios>[number];

export function projectAudit(scenarios: readonly AuditScenario[], selected: ReadonlySet<string>) {
  return scenarios.flatMap(({ row, plan, options, volume }) => {
    if (!options.some(({ key }) => selected.has(key))) return [];
    const swaps = plan?.swaps.filter(({ partIndex }) => selected.has(`${row.code}:${partIndex}`));
    const report = plan && swaps ? gradePack(applySwaps(plan.pack, swaps)) : null;
    const wasteGrams = report ? Math.max(0, report.totalGrams - report.recyclableGrams) : row.afterGrams;
    return [{ code: row.code, grade: report?.grade ?? null, wasteGrams, avoidedTonnes: annualTonnes(row.beforeGrams - wasteGrams, volume) }];
  });
}
