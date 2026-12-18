import { expect, it } from "vitest";
import type { AuditRedesign } from "../lib/audit-redesigns";
import { auditTestChecklistCsv } from "../lib/audit-test-checklist";
import type { Pack } from "../lib/engine/grade";
import { createRedesignHash } from "../lib/redesign";
import type { SavedAudit } from "../lib/saved-audits";
import { findSample } from "../lib/samples";

const origin = "https://packgrade.example.org";
const water = findSample("demo-water")!;
const yogurt = findSample("demo-yogurt")!;
const audit: Pick<SavedAudit, "name" | "rows"> = {
  name: "Launch catalogue",
  rows: [water, yogurt, findSample("demo-chips")!].map(({ code, name }) => ({
    code, name, status: "no-data", message: "No packaging data in audit snapshot",
  })),
};

function link(product: typeof water, design: Pack = product): AuditRedesign {
  const saved = createRedesignHash({ product, original: product, design });
  if (!("hash" in saved)) throw new Error(saved.error);
  return { hash: saved.hash, recorded: 0, planned: 0, inProgress: 0, completed: 0 };
}

it("exports guidance follow-ups, recorded evidence and links for the entire audit", () => {
  const parts = [...water.parts];
  parts[2] = { ...parts[2], material: "en:pp-5-polypropylene", sleeve: {
    bottleSize: "up-to-500", coverage: 66, recyClassCoverage: 58, floatResult: "sinks",
    tests: {
      "SORT-S-01": { status: "completed", evidence: "https://example.org/nir?run=3&lot=2" },
      "PET-CG-02": { evidence: "https://example.org/compatibility" },
    },
  } };
  const waterLink = link(water, { ...water, parts });
  const yogurtLink = link(yogurt);
  const csv = auditTestChecklistCsv(audit, new Map([[water.code, waterLink], [yogurt.code, yogurtLink]]), origin)!;

  expect(csv).toContain('"SORT-S-01","SORT-S-01 near-infrared sorting","Completed","No"');
  expect(csv).toContain('"https://example.org/nir?run=3&lot=2"');
  expect(csv).toContain('"SORT-S-04","SORT-S-04 colour sorting for clear PET","To review","Yes"');
  expect(csv).toContain('"PET-CG-02","PET-CG-02 compatibility for clear PET","Status not set","Yes"');
  expect(csv).toContain('"SEP-01","Sorting Evaluation Protocol (PDF)","To review","Yes"');
  expect(csv.match(/,"SORT-S-01",/g)).toHaveLength(1);
  expect(csv).not.toContain('"PET-S-05"');
  expect(csv).toContain(`"${origin}/redesign${waterLink.hash}"`);
  expect(csv).toContain(`"demo-yogurt","Yogurt","Launch catalogue",,,,,"Redesign linked",,,,"${origin}/redesign${yogurtLink.hash}"`);
  expect(csv).not.toContain("demo-chips");
});

it("keeps evidence and test suggestions tied to the validated product link", () => {
  expect(auditTestChecklistCsv(audit, new Map([[water.code, link(yogurt)]]), origin)).toBeNull();
  const parts = [...water.parts];
  parts[2] = { ...parts[2], sleeve: { bottleSize: "up-to-500", recyClassCoverage: 60 } };
  const csv = auditTestChecklistCsv(audit, new Map([[water.code, link(water, { ...water, parts })]]), origin)!;
  expect(csv).toContain('"PET-S-05","PET-S-05 sink or float test","To review","Yes"');
  expect(csv).not.toContain('"SEP-01"');
});
