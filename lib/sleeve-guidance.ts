import type { GradeReport } from "./engine/grade";
import type { Material } from "./engine/materials";
import type { SleeveProtocol, SleeveTests } from "./sleeve-tests";

export const sleeveBottleSizes = {
  "up-to-500": "500 mL or less",
  "over-500-up-to-550": "Over 500 mL, up to 550 mL",
  "over-550": "Over 550 mL",
  "up-to-550": "550 mL or less (APR only)",
} as const;

type SleeveBottleSize = keyof typeof sleeveBottleSizes;

export type SleeveDetails = {
  coverage?: number | string;
  recyClassCoverage?: number | string;
  bottleSize?: SleeveBottleSize;
  floatResult?: "floats" | "sinks";
  tests?: SleeveTests;
};

export type GuidanceLink = { label: string; url: string };
type SleeveFinding = { text: string; protocols?: readonly SleeveProtocol[] };
type CoverageFinding = SleeveFinding & { limit: string; outcome: "To enter" | "Needs bottle volume" | "Within limit" | "Over limit" };

export const sleeveSources = {
  apr: {
    label: "APR PET label guidance",
    url: "https://plasticsrecycling.org/apr-design-hub/apr-design-guide/pet-rigid/#surface-area-coverage",
  },
  recyClass: {
    label: "RecyClass PET bottle guidance (PDF)",
    url: "https://recyclass.eu/wp-content/uploads/2026/04/RecyClass-DfR-Guidelines-Transparent-clear-light-blue-PET-bottles.pdf",
  },
};

const aprFloatFindings: Record<"floats" | "sinks" | "untested", SleeveFinding> = {
  floats: { text: "A floating sleeve can separate from PET flakes. APR also evaluates its film, ink and adhesive." },
  sinks: {
    text: "APR calls for compatibility testing (PET-CG-02) for sinking film labels.",
    protocols: ["PET-CG-02"],
  },
  untested: {
    text: "Float-test the finished sleeve, including ink and any adhesive.",
    protocols: ["PET-S-05"],
  },
};

const nonPetFilms = new Set<Material>(["pp", "pe", "hdpe", "ldpe", "pvc", "ps", "eps"]);

export function isSleeveBottleSize(value: unknown): value is SleeveBottleSize {
  return typeof value === "string" && Object.hasOwn(sleeveBottleSizes, value);
}

export function petSleeveIndexes({ warnings }: GradeReport) {
  return new Set(warnings.flatMap(({ code, partIndex }) => code === "sleeve" && partIndex !== undefined ? [partIndex] : []));
}

export function sleeveCoverage(value: SleeveDetails["coverage"]) {
  if (value === undefined || (typeof value === "string" && !value.trim())) return undefined;
  const coverage = Number(value);
  return Number.isFinite(coverage) && coverage >= 0 && coverage <= 100 ? coverage : undefined;
}

export function sleeveSortingGuidance(details: SleeveDetails, material: Material): CoverageFinding {
  const smallLimit = 55;
  const largeLimit = 75;
  const coverage = sleeveCoverage(details.coverage);
  const limit = details.bottleSize && (details.bottleSize === "over-550" ? largeLimit : smallLimit);

  const limitText = limit === undefined ? `${smallLimit}% / ${largeLimit}%` : `${limit}%`;

  if (coverage === undefined) {
    return { limit: limitText, outcome: "To enter", text: `APR prefers coverage up to ${smallLimit}% for bottles up to 550 mL and up to ${largeLimit}% for larger bottles.` };
  }
  if (limit === undefined && coverage > smallLimit && coverage <= largeLimit) {
    return { limit: limitText, outcome: "Needs bottle volume", text: `Select the bottle body volume. APR’s preferred limits are ${smallLimit}% up to 550 mL and ${largeLimit}% for larger bottles.` };
  }
  if (coverage <= (limit ?? smallLimit)) {
    return { limit: limitText, outcome: "Within limit", text: limit === undefined ? "Coverage is within APR’s preferred limit for either bottle size."
      : `Coverage is within APR’s ${limit}% preferred limit.` };
  }

  const exceeded = limit === undefined ? "Coverage exceeds APR’s preferred limit for either bottle size."
    : `Coverage exceeds APR’s ${limit}% preferred limit.`;
  if (nonPetFilms.has(material)) {
    return {
      limit: limitText,
      outcome: "Over limit",
      text: `${exceeded} APR calls for a near-infrared sorting test (SORT-S-01) and a colour sorting test for clear PET (SORT-S-04).`,
      protocols: ["SORT-S-01", "SORT-S-04"],
    };
  }
  return { limit: limitText, outcome: "Over limit", text: `${exceeded} Check APR’s sorting requirements for the specific sleeve film. Crystallizable PET films have separate criteria.` };
}

export function sleeveFloatGuidance(floatResult: SleeveDetails["floatResult"]): SleeveFinding {
  return aprFloatFindings[floatResult ?? "untested"];
}

export function trackedSleeveProtocols(details: SleeveDetails, material: Material) {
  const sorting = sleeveSortingGuidance(details, material);
  const flotation = sleeveFloatGuidance(details.floatResult);
  return new Set<SleeveProtocol>([
    "PET-S-05", ...(sorting.protocols ?? []), ...(flotation.protocols ?? []), "SEP-01",
    ...Object.keys(details.tests ?? {}) as SleeveProtocol[],
  ]);
}

export function recyClassSortingGuidance({ recyClassCoverage, bottleSize }: SleeveDetails): CoverageFinding {
  const smallLimit = 50;
  const largeLimit = 70;
  const coverage = sleeveCoverage(recyClassCoverage);
  const limits = `RecyClass suggests up to ${smallLimit}% coverage for bottles up to 500 mL and up to ${largeLimit}% for larger bottles.`;

  // Older redesigns may only specify that the bottle is within APR’s 550 mL limit.
  const limit = !bottleSize || bottleSize === "up-to-550" ? undefined
    : bottleSize === "up-to-500" ? smallLimit : largeLimit;
  const limitText = limit === undefined ? `${smallLimit}% / ${largeLimit}%` : `${limit}%`;
  if (coverage === undefined) return { limit: limitText, outcome: "To enter", text: limits };
  if (limit === undefined && coverage > smallLimit && coverage <= largeLimit) {
    return { limit: limitText, outcome: "Needs bottle volume", text: `Select whether the bottle is above 500 mL. ${limits}` };
  }
  const scope = limit === undefined ? "RecyClass’s guideline for either bottle size" : `RecyClass’s ${limit}% guideline`;
  return coverage <= (limit ?? smallLimit) ? { limit: limitText, outcome: "Within limit", text: `Coverage is within ${scope}.` }
    : { limit: limitText, outcome: "Over limit", text: `Coverage exceeds ${scope}. Review the Sorting Evaluation Protocol.`, protocols: ["SEP-01"] };
}

export function recyClassSleeveGuidance(material: Material, floatResult: SleeveDetails["floatResult"]) {
  if (material === "petg") return "RecyClass lists PETG sleeves as incompatible, including foamed PETG.";
  if (floatResult === "sinks") return "RecyClass lists sleeves denser than 1 g/cm³ as incompatible. Check the finished sleeve’s density.";
  return "The sorting protocol flags full-body sleeves and labels of a different polymer that cover more than 50% of the bottle surface.";
}
