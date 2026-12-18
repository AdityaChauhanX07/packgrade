import type { GradeReport } from "./engine/grade";
import type { Material } from "./engine/materials";

export type SleeveDetails = {
  coverage?: number | string;
  bottleSize?: "up-to-550" | "over-550";
  floatResult?: "floats" | "sinks";
};

const nonPetFilms = new Set<Material>(["pp", "pe", "hdpe", "ldpe", "pvc", "ps", "eps"]);

export function petSleeveIndexes({ warnings }: GradeReport) {
  return new Set(warnings.flatMap(({ code, partIndex }) => code === "sleeve" && partIndex !== undefined ? [partIndex] : []));
}

export function sleeveCoverage(value: SleeveDetails["coverage"]) {
  if (value === undefined || (typeof value === "string" && !value.trim())) return undefined;
  const coverage = Number(value);
  return Number.isFinite(coverage) && coverage >= 0 && coverage <= 100 ? coverage : undefined;
}

export function sleeveSortingGuidance(details: SleeveDetails, material: Material) {
  const smallLimit = 55;
  const largeLimit = 75;
  const coverage = sleeveCoverage(details.coverage);
  const limit = details.bottleSize === "up-to-550" ? smallLimit : details.bottleSize === "over-550" ? largeLimit : undefined;

  if (coverage === undefined) {
    return "Measure coverage against the bottle’s side wall and shoulder.";
  }
  if (limit === undefined && coverage > smallLimit && coverage <= largeLimit) {
    return `Select the bottle body volume. APR’s preferred limits are ${smallLimit}% up to 550 mL and ${largeLimit}% for larger bottles.`;
  }
  if (coverage <= (limit ?? smallLimit)) {
    return limit === undefined ? "Coverage is within APR’s preferred limit for either bottle size."
      : `Coverage is within APR’s ${limit}% preferred limit.`;
  }

  const exceeded = limit === undefined ? "Coverage exceeds APR’s preferred limit for either bottle size."
    : `Coverage exceeds APR’s ${limit}% preferred limit.`;
  return nonPetFilms.has(material)
    ? `${exceeded} APR calls for a near-infrared sorting test (SORT-S-01) and a colour sorting test for clear PET (SORT-S-04).`
    : `${exceeded} Check APR’s sorting requirements for the specific sleeve film. Crystallizable PET films have separate criteria.`;
}
