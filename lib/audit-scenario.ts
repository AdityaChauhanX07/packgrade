import { annualTonnes, type AuditFixPlan, type AuditRow } from "./audit";
import { formatCsv } from "./csv";
import { applySwaps } from "./engine/fixes";
import { gradePack } from "./engine/grade";
import { implementationStatuses, type ImplementationStatus, type SavedAudit, type SavedScenario } from "./saved-audits";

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
    const options = plan ? plan.swaps.map(({ partIndex, label }) => ({
      key: `${row.code}:${partIndex}`,
      label: plan.swaps.some((swap) => swap.partIndex !== partIndex && swap.label === label) ? `${label} (part ${partIndex + 1})` : label,
      partIndex,
    }))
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

export function summariseProjection(projections: ReturnType<typeof projectAudit>) {
  let avoidedTonnes = 0;
  let missingVolumes = 0;
  for (const projection of projections) {
    if (projection.avoidedTonnes === null) missingVolumes++;
    else avoidedTonnes += projection.avoidedTonnes;
  }
  return { avoidedTonnes, missingVolumes };
}

export function compareAuditScenarios(scenarios: readonly AuditScenario[], firstFixes: readonly string[], secondFixes: readonly string[]) {
  const available = new Set(scenarios.flatMap(({ options }) => options.map(({ key }) => key)));

  function withProjection(fixes: readonly string[]) {
    const unique = new Set(fixes);
    const selected = new Set([...unique].filter((key) => available.has(key)));
    return {
      selected,
      unavailable: unique.size - selected.size,
      ...summariseProjection(projectAudit(scenarios, selected)),
    };
  }

  const first = withProjection(firstFixes);
  const second = withProjection(secondFixes);
  const differences = scenarios.flatMap(({ row, options }) => {
    const firstOnly: string[] = [];
    const secondOnly: string[] = [];
    for (const { key, label, partIndex } of options) {
      const inFirst = first.selected.has(key);
      const inSecond = second.selected.has(key);
      if (inFirst === inSecond) continue;
      const changes = inFirst ? firstOnly : secondOnly;
      changes.push(partIndex === null ? row.changes.join(", ") : label);
    }
    return firstOnly.length || secondOnly.length ? [{ code: row.code, name: row.name, firstOnly, secondOnly }] : [];
  });
  return { first, second, differences };
}

export function scenarioChecklist(products: readonly AuditScenario[], fixes: readonly string[]) {
  const selected = new Set(fixes);
  const productsByCode = new Map(products.map((product) => [product.row.code, product]));
  const projections = projectAudit(products, selected);
  let matched = 0;

  const items = projections.map((projection) => {
    const { row, options, plan, volume } = productsByCode.get(projection.code)!;
    const choices = options.filter(({ key }) => selected.has(key));
    matched += choices.length;
    const fixes = plan ? choices.map(({ label }) => label) : row.changes;
    return { row, fixes, volume, ...projection };
  });
  return { items, unavailable: selected.size - matched };
}

export function scenarioChecklistCsv(audit: SavedAudit, scenario: SavedScenario, products: readonly AuditScenario[],
  statuses: ReadonlyMap<string, ImplementationStatus> = new Map(),
) {
  const { items, unavailable } = scenarioChecklist(products, scenario.fixes);
  const records = items.map(({ code, row, fixes, volume, grade, wasteGrams, avoidedTonnes }) => {
    const status = statuses.get(code);
    return [
      code, row.name, fixes.join(" | "), row.grade, grade, volume, row.beforeGrams, wasteGrams, avoidedTonnes,
      row.confidence, row.capturedAt ?? null, audit.name, audit.savedAt, scenario.name, scenario.savedAt,
      status ? implementationStatuses[status] : null,
    ];
  });
  const header = [
    "barcode", "product", "selected_fixes", "baseline_grade", "projected_grade", "units_per_year",
    "non_recyclable_g_per_pack", "projected_non_recyclable_g_per_pack", "estimated_tonnes_avoided_per_year",
    "confidence", "snapshot_captured_at", "audit", "audit_saved_at", "scenario", "scenario_saved_at", "implementation_status",
  ];
  return { csv: records.length ? formatCsv([header, ...records]) : null, unavailable };
}
