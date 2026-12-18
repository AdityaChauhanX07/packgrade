import { gradePack, type GradeReport, type GradedPart, type Pack, type PackagingPart } from "./engine/grade";
import { materialRules } from "./engine/materials";
import { materialTaxonomy, shapeTaxonomy } from "./engine/taxonomy";
import { positiveNumber } from "./engine/weights";
import { parsePackCode } from "./pack-code";
import { isSleeveBottleSize, petSleeveIndexes, sleeveCoverage, type SleeveDetails } from "./sleeve-guidance";
import { readSleeveTests } from "./sleeve-tests";

const maxLinkData = 8_000;
const hashPrefix = "#design=";
const weightFields = {
  specified: "weight_specified",
  measured: "weight_measured",
  provided: "weight",
  estimated: "estimatedUnitGrams",
} as const;

type SavedPart = [
  shape: string | null,
  material: string | null,
  count: number,
  weight: number | null,
  source: GradedPart["weightSource"] | null,
  contents: string | null,
  sleeve?: SleeveDetails,
];

export type RedesignProduct = { code: string; name: string };
type SharedRedesign = { product: RedesignProduct; original: Pack; design: Pack };

export function weightInput(part: PackagingPart) {
  return part.weight_specified ?? part.weight_measured ?? part.weight ?? part.estimatedUnitGrams;
}

function saveParts(pack: Pack, scored: readonly GradedPart[], holdWeights: boolean, sleeveIndexes?: ReadonlySet<number>): SavedPart[] {
  return scored.map(({ index, units, unitGrams, weightSource }) => {
    const part = pack.parts[index];
    const automatic = weightSource === "estimated" && !holdWeights && positiveNumber(part.estimatedUnitGrams) === undefined;
    const saved: SavedPart = [
      shapeTaxonomy.resolve(part.shape)?.id ?? null,
      materialTaxonomy.resolve(part.material)?.id ?? null,
      units,
      automatic ? null : unitGrams,
      automatic ? null : weightSource,
      part.quantity_per_unit ?? null,
    ];
    if (sleeveIndexes?.has(index) && part.sleeve) {
      const { bottleSize, floatResult } = part.sleeve;
      const coverage = sleeveCoverage(part.sleeve.coverage);
      const recyClassCoverage = sleeveCoverage(part.sleeve.recyClassCoverage);
      const tests = readSleeveTests(part.sleeve.tests);
      const hasTests = tests && Object.keys(tests).length > 0;
      if (coverage !== undefined || recyClassCoverage !== undefined || bottleSize || floatResult || hasTests) {
        saved.push({ coverage, recyClassCoverage, bottleSize, floatResult, ...(hasTests ? { tests } : {}) });
      }
    }
    return saved;
  });
}

function isWeightSource(value: unknown): value is keyof typeof weightFields {
  return typeof value === "string" && Object.hasOwn(weightFields, value);
}

function isSavedCoverage(value: unknown): value is number | undefined {
  return value === undefined || (typeof value === "number" && sleeveCoverage(value) !== undefined);
}

function readSleeve(value: unknown): SleeveDetails | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const { coverage, recyClassCoverage, bottleSize, floatResult, tests } = value as Record<string, unknown>;
  if (!isSavedCoverage(coverage) || !isSavedCoverage(recyClassCoverage)) return null;
  if (bottleSize !== undefined && !isSleeveBottleSize(bottleSize)) return null;
  if (floatResult !== undefined && floatResult !== "floats" && floatResult !== "sinks") return null;
  const records = tests === undefined ? undefined : readSleeveTests(tests);
  if (records === null) return null;
  return { coverage, recyClassCoverage, bottleSize, floatResult, ...(records ? { tests: records } : {}) };
}

function readParts(value: unknown): PackagingPart[] | null {
  if (!Array.isArray(value) || !value.length) return null;
  const parts: PackagingPart[] = [];
  let totalWeight = 0;

  for (const item of value) {
    if (!Array.isArray(item) || (item.length !== 6 && item.length !== 7)) return null;
    const [shape, material, count, weight, source, contents] = item;
    if (shape !== null && (typeof shape !== "string" || !shapeTaxonomy.resolve(shape))) return null;
    const materialId = typeof material === "string" ? materialTaxonomy.resolve(material)?.id : undefined;
    if (material !== null && (!materialId || materialTaxonomy.inherit(materialId, materialRules) === "gas")) return null;
    if (!Number.isSafeInteger(count) || count < 1 || (contents !== null && typeof contents !== "string")) return null;

    const part: PackagingPart = { shape, material, number_of_units: count, quantity_per_unit: contents };
    if (source !== null) {
      if (!isWeightSource(source) || typeof weight !== "number" || weight <= 0) return null;
      totalWeight += weight * count;
      if (!Number.isFinite(totalWeight * 100)) return null;
      part[weightFields[source]] = weight;
    } else if (weight !== null) {
      return null;
    }
    if (item.length === 7) {
      const sleeve = readSleeve(item[6]);
      if (!sleeve) return null;
      part.sleeve = sleeve;
    }
    parts.push(part);
  }

  return parts;
}

export function redesignInputError(design: Pack, report: GradeReport, action: "sharing" | "downloading the review") {
  const sleeveIndexes = petSleeveIndexes(report);
  for (const { index } of report.parts) {
    const part = design.parts[index];
    const count = positiveNumber(part.number_of_units ?? 1);
    const weight = weightInput(part);
    if (!Number.isSafeInteger(count) || (weight !== undefined && weight !== "" && positiveNumber(weight) === undefined)) {
      return `Enter valid counts and weights before ${action}.`;
    }
    if (!sleeveIndexes.has(index) || !part.sleeve) continue;
    const { coverage, recyClassCoverage, tests } = part.sleeve;
    if ([coverage, recyClassCoverage].some((value) => value !== undefined && sleeveCoverage(value) === undefined)) {
      return `Enter sleeve coverage from 0 to 100% before ${action}.`;
    }
    if (tests !== undefined && !readSleeveTests(tests)) return `Enter a valid HTTP or HTTPS evidence link before ${action}.`;
  }
  return null;
}

export function createRedesignHash({ product, original, design }: SharedRedesign): { hash: string } | { error: string } {
  if (!parsePackCode(product.code) || !product.name.trim()) return { error: "This product cannot be shared." };

  const before = gradePack(original);
  const after = gradePack(design);
  if (before.score === null || after.score === null || before.parts.length !== after.parts.length
      || before.parts.some((part, index) => part.index !== after.parts[index].index)) {
    return { error: "A shareable redesign needs scored packaging parts." };
  }

  const error = redesignInputError(design, after, "sharing");
  if (error) return { error };

  if (!Number.isFinite(before.score) || !Number.isFinite(after.score)) {
    return { error: "The packaging weights are too large to share." };
  }

  // Store the inputs so opening a link does not depend on the current product record.
  const bytes = new TextEncoder().encode(JSON.stringify({
    v: 1, code: product.code, name: product.name, quantity: original.quantity ?? null,
    complete: original.complete === true,
    original: saveParts(original, before.parts, true),
    design: saveParts(design, after.parts, false, petSleeveIndexes(after)),
  }));
  if (bytes.length > maxLinkData * 3 / 4) return { error: "This redesign is too large to share as a link." };

  const data = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return { hash: hashPrefix + data };
}

export function readRedesignHash(hash: string): SharedRedesign | null {
  if (!hash.startsWith(hashPrefix)) return null;
  const data = hash.slice(hashPrefix.length);
  if (data.length > maxLinkData || !/^[A-Za-z0-9_-]+$/.test(data)) return null;

  try {
    const bytes = Uint8Array.from(atob(data.replace(/-/g, "+").replace(/_/g, "/")), (char) => char.charCodeAt(0));
    const saved = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
    if (!saved || saved.v !== 1 || typeof saved.code !== "string" || typeof saved.name !== "string"
        || !saved.name.trim() || typeof saved.complete !== "boolean"
        || (saved.quantity !== null && typeof saved.quantity !== "string")) return null;

    const code = parsePackCode(saved.code);
    const original = readParts(saved.original);
    const design = readParts(saved.design);
    if (!code || !original || !design || original.length !== design.length) return null;

    const { quantity, complete } = saved;
    return {
      product: { code, name: saved.name },
      original: { quantity, complete, parts: original },
      design: { quantity, complete, parts: design },
    };
  } catch {
    return null;
  }
}
