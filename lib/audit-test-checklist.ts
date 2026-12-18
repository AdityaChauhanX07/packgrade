import type { AuditRedesign } from "./audit-redesigns";
import { formatCsv } from "./csv";
import { gradePack, type GradedPart } from "./engine/grade";
import { readRedesignHash } from "./redesign";
import type { SavedAudit } from "./saved-audits";
import { petSleeveIndexes, recyClassSortingGuidance, sleeveFloatGuidance, sleeveSortingGuidance, type SleeveDetails } from "./sleeve-guidance";
import { evidenceUrl, sleeveProtocols, sleeveTestStatuses, type SleeveProtocol } from "./sleeve-tests";

function sleeveChecklist(part: GradedPart, details: SleeveDetails) {
  const aprSorting = sleeveSortingGuidance(details, part.material);
  const aprFloat = sleeveFloatGuidance(details.floatResult);
  const recyClass = recyClassSortingGuidance(details);
  const recorded = Object.keys(details.tests ?? {}) as SleeveProtocol[];
  const protocols = new Set<SleeveProtocol>([
    ...(aprSorting.protocols ?? []), ...(aprFloat.protocols ?? []),
    ...(part.material === "petg" ? [] : recyClass.protocols ?? []), ...recorded,
  ]);

  return [...protocols].map((code) => {
    const test = details.tests?.[code];
    const status = test?.status ? sleeveTestStatuses[test.status] : test ? "Status not set" : "To review";
    const outstanding = test?.status === "completed" ? "No" : "Yes";
    const protocol = sleeveProtocols[code];
    return [part.index + 1, part.materialName, code, protocol.label, status, outstanding, protocol.url, evidenceUrl(test?.evidence) ?? null];
  });
}

export function auditTestChecklistCsv(audit: Pick<SavedAudit, "name" | "rows">, links: ReadonlyMap<string, AuditRedesign>, origin: string) {
  const records = audit.rows.flatMap((row) => {
    const link = links.get(row.code);
    if (!link) return [];
    const saved = readRedesignHash(link.hash);
    if (!saved || saved.product.code !== row.code) return [];

    const report = gradePack(saved.design);
    const sleeves = petSleeveIndexes(report);
    const tests = report.parts.filter(({ index }) => sleeves.has(index))
      .flatMap((part) => sleeveChecklist(part, saved.design.parts[part.index].sleeve ?? {}));
    const redesignUrl = new URL(`/redesign${link.hash}`, origin).href;
    const product = [row.code, row.name || saved.product.name, audit.name];
    return tests.length ? tests.map((test) => [...product, ...test, redesignUrl])
      : [[...product, null, null, null, null, "Redesign linked", null, null, null, redesignUrl]];
  });
  const header = [
    "barcode", "product", "audit", "part_number", "sleeve_material", "protocol_code",
    "test", "status", "outstanding", "protocol_url", "evidence_url", "redesign_url",
  ];
  return records.length ? formatCsv([header, ...records]) : null;
}
