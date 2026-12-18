import { describe, expect, it } from "vitest";
import { gradeFor, gradePack, type PackagingPart } from "../lib/engine/grade";
import { materialRules } from "../lib/engine/materials";
import { shapeRules } from "../lib/engine/shapes";
import { materialTaxonomy, shapeTaxonomy } from "../lib/engine/taxonomy";
import { parseQuantity } from "../lib/engine/weights";
import materials from "../lib/taxonomy/materials.json";

describe("taxonomy rules", () => {
  it("uses upstream IDs for every explicit rule", () => {
    for (const [rules, taxonomy] of [[materialRules, materialTaxonomy], [shapeRules, shapeTaxonomy]] as const) {
      for (const id of rules.keys()) expect(taxonomy.resolve(id)?.id).toBe(id);
    }
  });

  it("classifies every upstream material, with an unknown fallback for generic entries", () => {
    for (const { id } of materials) {
      const report = gradePack({ parts: [{ material: id, weight: 1 }] });
      if (materialTaxonomy.inherit(id, materialRules) === "gas") {
        expect(report.score).toBeNull();
      } else {
        expect(report.score).toBeGreaterThanOrEqual(0);
        expect(report.score).toBeLessThanOrEqual(100);
        expect(report.parts[0].materialId).toBe(id);
      }
    }
  });

  it("resolves aliases, v3 objects and nearest parents", () => {
    const [part] = gradePack({ parts: [{
      material: { id: "en:corrugated-cardboard" },
      shape: "en:outer-open-end-box",
      recycling: { id: "en:recycle-in-cardboard-bin" },
    }] }).parts;

    expect(part).toMatchObject({
      material: "paper",
      shape: "sleeve",
      shapeGroup: "secondary",
      unitGrams: 15,
      recyclingName: "recycle in cardboard bin",
    });
    expect(materialTaxonomy.resolve("en:PET")?.id).toBe("en:pet-1-polyethylene-terephthalate");
    expect(materialTaxonomy.resolve("en:81 C/PAP")?.id).toBe("xx:81-c-pap");
    expect(materialTaxonomy.resolve("Clear PET")?.id).toBe("en:pet-transparent");
  });
});

describe("quantity and weight", () => {
  it.each([
    ["4 x 125 g", { amount: 125, unit: "g", units: 4 }],
    ["33cl", { amount: 330, unit: "ml", units: 1 }],
    ["1.5 L", { amount: 1500, unit: "ml", units: 1 }],
    ["2 × 0,5 kg", { amount: 500, unit: "g", units: 2 }],
  ])("parses %s", (input, expected) => {
    expect(parseQuantity(input)).toEqual(expected);
  });

  it.each(["0 ml", "0 × 125 g", "a handful", "2 bags", "-3g"])("ignores %s", (input) => {
    expect(parseQuantity(input)).toBeUndefined();
  });

  it("prefers provided weights and multiplies by the number of parts", () => {
    const pack = gradePack({ parts: [
      { shape: "pot", number_of_units: "4", weight_specified: "4.5", weight_measured: 4 },
      { shape: "lid", number_of_units: 4, weight_specified: -1, weight_measured: 0.4 },
      { shape: "sleeve", weight: 12 },
    ] });
    expect(pack.parts.map(({ weightSource }) => weightSource)).toEqual(["specified", "measured", "provided"]);
    expect(pack.totalGrams).toBeCloseTo(31.6);
  });

  it("uses the part quantity before the product quantity", () => {
    const pack = gradePack({ quantity: "4 x 125 g", parts: [
      { shape: "pot", number_of_units: 4, quantity_per_unit: "100 g" },
      { shape: "box" },
      { shape: "pot", number_of_units: 4 },
    ] });
    expect(pack.parts.map(({ unitGrams, weightSource }) => [unitGrams, weightSource])).toEqual([
      [4, "estimated"], [50, "estimated"], [5, "estimated"],
    ]);
  });
});

describe("grade bands", () => {
  it.each([
    [100, "A"], [95, "A"], [94.999, "B"], [80, "B"], [79.999, "C"],
    [70, "C"], [69.999, "D"], [50, "D"], [49.999, "E"], [0, "E"],
  ])("assigns %s%% to %s", (score, grade) => {
    expect(gradeFor(score)).toBe(grade);
  });

  it("uses mass as the denominator and excludes gas and no-material entries", () => {
    const report = gradePack({ parts: [
      { shape: "jar", material: "glass", weight: 3 },
      { shape: "lid", material: "PVC", weight: 2 },
      { material: "en:co2-carbon-dioxide", weight: 20 },
      { material: "en:no-material", weight: 20 },
    ] });
    expect(report).toMatchObject({ grade: "D", totalGrams: 5, recyclableGrams: 3, score: 60 });
    expect(report.parts).toHaveLength(2);
  });

  it("leaves an empty pack without a grade", () => {
    expect(gradePack({ parts: [], complete: true })).toMatchObject({
      grade: null, score: null, confidence: { level: "low", score: 0 },
    });
  });
});

describe("shape adjustments", () => {
  it.each<[PackagingPart, number]>([
    [{ shape: "film", material: "PP" }, 30],
    [{ shape: "coffee capsule", material: "Aluminium" }, 30],
    [{ shape: "tray", material: "Clear PET" }, 60],
    [{ shape: "brick", material: "paper" }, 40],
    [{ shape: "brick" }, 40],
    [{ shape: "bottle" }, 0],
    [{ shape: "film", material: "soft plastic" }, 20],
  ])("scores %o at %s%%", (part, share) => {
    expect(gradePack({ parts: [part] }).parts[0].share).toBe(share);
  });

  it("zeros a PETG sleeve only when the pack has a PET bottle", () => {
    const sleeve = { shape: "sleeve", material: "PETG" };
    expect(gradePack({ parts: [sleeve] }).score).toBe(10);

    const report = gradePack({ parts: [{ shape: "bottle", material: "PET" }, sleeve] });
    expect(report.parts[1].share).toBe(0);
    expect(report.warnings).toContainEqual(expect.objectContaining({
      code: "contamination", severity: "high", partIndex: 1,
    }));
  });
});

describe("confidence", () => {
  it("tracks mass coverage and completeness independently", () => {
    const report = gradePack({ parts: [
      { shape: "jar", material: "glass", weight_specified: 25 },
      { shape: "tray", material: "plastic" },
      { shape: "film" },
    ] });

    expect(report.confidence).toMatchObject({ level: "medium", complete: false });
    expect(report.confidence.materialCoverage).toBeCloseTo(25 / 45);
    expect(report.confidence.weightCoverage).toBeCloseTo(25 / 45);
    expect(report.warnings.filter(({ code }) => code === "unspecified")).toHaveLength(2);
    expect(report.warnings).toContainEqual(expect.objectContaining({ code: "incomplete" }));
  });

  it("includes exactly 45% in medium confidence", () => {
    const report = gradePack({ parts: [{ weight: 20 }], complete: true });
    expect(report.confidence).toMatchObject({ level: "medium", score: 0.45 });
  });
});
