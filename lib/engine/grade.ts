import {
  glassMaterials, materialClasses, materialRules, paperMaterials, petMaterials, plastics, problemPlastics,
  unspecifiedMaterials, type Material,
} from "./materials";
import { shapeGroups, shapeRules, type Shape, type ShapeGroup } from "./shapes";
import { materialTaxonomy, recyclingTaxonomy, shapeTaxonomy, type TaxonomyField } from "./taxonomy";
import { estimateWeight, parseQuantity, positiveNumber } from "./weights";
import type { SleeveDetails } from "../sleeve-guidance";

export type PackagingPart = {
  shape?: TaxonomyField;
  material?: TaxonomyField;
  recycling?: TaxonomyField;
  number_of_units?: number | string | null;
  quantity_per_unit?: string | null;
  weight_specified?: number | string | null;
  weight_measured?: number | string | null;
  weight?: number | string | null;
  estimatedUnitGrams?: number;
  sleeve?: SleeveDetails;
};

export type Pack = {
  parts: readonly PackagingPart[];
  complete?: boolean;
  quantity?: string | null;
};

export const gradeBands = [
  { grade: "A", minimum: 95 },
  { grade: "B", minimum: 80 },
  { grade: "C", minimum: 70 },
  { grade: "D", minimum: 50 },
  { grade: "E", minimum: 0 },
] as const;

export type Grade = (typeof gradeBands)[number]["grade"];

export function gradeFor(score: number): Grade {
  return gradeBands.find(({ minimum }) => score >= minimum)?.grade ?? "E";
}

export const confidenceWeights = { material: 55, weight: 30, complete: 15 } as const;
export const confidenceLevels = [
  { level: "high", minimum: 0.75 },
  { level: "medium", minimum: 0.45 },
  { level: "low", minimum: 0 },
] as const;

export const shapeAdjustments = {
  carton: { share: 40, reason: "The brick shape needs a dedicated carton recycling stream." },
  flexible: { share: 30, reason: "Flexible plastics need a separate collection and sorting route." },
  small: { factor: 0.3, reason: "Small items can fall through sorting screens." },
  thermoform: { share: 60, reason: "PET thermoforms have fewer recycling routes than PET bottles." },
  contamination: { share: 0, reason: "A PETG or PVC label can contaminate PET bottle recycling." },
} as const;

const warningTypes = {
  laminate: { severity: "high", message: "Bonded layers are difficult to separate." },
  contamination: { severity: "high", message: shapeAdjustments.contamination.reason },
  polymer: { severity: "high", message: "This polymer has limited packaging recycling routes." },
  ceramic: { severity: "high", message: "Ceramic can contaminate the pack’s glass recycling stream." },
  battery: { severity: "high", message: "The battery needs dedicated collection." },
  sleeve: { severity: "medium", message: "The sleeve may hide the PET bottle from sorting equipment." },
  coated: { severity: "medium", message: "Paper bonded to plastic needs a specialist recycling route." },
  colour: { severity: "medium", message: "Coloured or opaque PET limits recycling options." },
  compostable: { severity: "medium", message: "Compostable plastic needs a separate collection route." },
  flexible: { severity: "medium", message: shapeAdjustments.flexible.reason },
  small: { severity: "medium", message: shapeAdjustments.small.reason },
  unspecified: { severity: "info", message: "Part material is missing or only broadly specified." },
  incomplete: { severity: "info", message: "The packaging list may be incomplete." },
} as const;

type WarningCode = keyof typeof warningTypes;

export type Warning = { code: WarningCode; partIndex?: number } & (typeof warningTypes)[WarningCode];

export type GradedPart = {
  index: number;
  shape: Shape;
  shapeGroup: ShapeGroup;
  shapeName: string;
  material: Material;
  materialId: string | null;
  materialName: string;
  recyclingName: string | null;
  units: number;
  unitGrams: number;
  grams: number;
  weightSource: "specified" | "measured" | "provided" | "estimated";
  share: number;
  reasons: string[];
};

function isNoMaterial(field: TaxonomyField | undefined) {
  const value = typeof field === "string" ? field : field?.id;
  return typeof value === "string" && /^(?:en:)?(?:none|no[- ]material)$/i.test(value.trim());
}

function weigh(part: PackagingPart, shape: Shape, material: Material, units: number, quantity?: string | null) {
  const specified = positiveNumber(part.weight_specified);
  if (specified !== undefined) return { unitGrams: specified, weightSource: "specified" as const };
  const measured = positiveNumber(part.weight_measured);
  if (measured !== undefined) return { unitGrams: measured, weightSource: "measured" as const };
  const provided = positiveNumber(part.weight);
  if (provided !== undefined) return { unitGrams: provided, weightSource: "provided" as const };
  const estimate = positiveNumber(part.estimatedUnitGrams);
  if (estimate !== undefined) return { unitGrams: estimate, weightSource: "estimated" as const };

  const perUnit = parseQuantity(part.quantity_per_unit);
  const packSize = parseQuantity(quantity);
  // Use the total contents for single outer parts, and one serving for repeated parts.
  const contents = perUnit ?? (packSize && units === 1
    ? { ...packSize, amount: packSize.amount * packSize.units }
    : packSize);
  return { unitGrams: estimateWeight(shape, material, contents), weightSource: "estimated" as const };
}

function normalisePart(part: PackagingPart, index: number, quantity?: string | null) {
  const materialEntry = materialTaxonomy.resolve(part.material);
  const sourceMaterial = materialTaxonomy.inherit(materialEntry?.id, materialRules) ?? "unknown";
  if (sourceMaterial === "gas" || isNoMaterial(part.material)) return [];

  const shapeEntry = shapeTaxonomy.resolve(part.shape);
  const shape = shapeTaxonomy.inherit(shapeEntry?.id, shapeRules) ?? "unknown";
  const count = positiveNumber(part.number_of_units);
  const units = count !== undefined && Number.isSafeInteger(count) ? count : 1;
  const material = shape === "carton" && (sourceMaterial === "unknown" || paperMaterials.has(sourceMaterial))
    ? "carton"
    : sourceMaterial;
  const shapeGroup = shape === "sleeve" && paperMaterials.has(material) ? "secondary" : shapeGroups[shape];
  const weight = weigh(part, shape, material, units, quantity);

  return [{
    index, shape, shapeGroup, material, sourceMaterial, units, ...weight, grams: units * weight.unitGrams,
    shapeName: shapeEntry?.name ?? "Unknown shape",
    materialId: materialEntry?.id ?? null,
    materialName: materialEntry && material === sourceMaterial ? materialEntry.name : materialClasses[material].name,
    recyclingName: recyclingTaxonomy.resolve(part.recycling)?.name ?? null,
  }];
}

function isPetThermoform(part: { shape: Shape; material: Material }) {
  return petMaterials.has(part.material) && ["tray", "pot", "box", "thermoform"].includes(part.shape);
}

export function gradePack(pack: Pack) {
  const parts = pack.parts.flatMap((part, index) => normalisePart(part, index, pack.quantity));
  const hasPetBottle = parts.some(({ shape, material }) => shape === "bottle" && petMaterials.has(material));
  const hasGlass = parts.some(({ material }) => glassMaterials.has(material));
  const warnings: Warning[] = [];

  let totalGrams = 0;
  let weightedShare = 0;
  let specificGrams = 0;
  let knownWeightGrams = 0;

  const gradedParts: GradedPart[] = parts.map(({ sourceMaterial, ...part }) => {
    const { index, material, shape, shapeGroup, grams, weightSource } = part;
    const { share: base, reason } = materialClasses[material];
    const reasons: string[] = [reason];
    let share: number = base;
    const warn = (code: WarningCode) => warnings.push({ code, partIndex: index, ...warningTypes[code] });

    if (material !== sourceMaterial) reasons.push(shapeAdjustments.carton.reason);

    if (shapeGroup === "flexible" && plastics.has(material)) {
      share = Math.min(share, shapeAdjustments.flexible.share);
      reasons.push(shapeAdjustments.flexible.reason);
      warn("flexible");
    }
    if (shapeGroup === "small") {
      share *= shapeAdjustments.small.factor;
      reasons.push(shapeAdjustments.small.reason);
      warn("small");
    }
    if (isPetThermoform(part)) {
      share = Math.min(share, shapeAdjustments.thermoform.share);
      reasons.push(shapeAdjustments.thermoform.reason);
    }
    if (hasPetBottle && shapeGroup === "label" && (material === "petg" || material === "pvc")) {
      share = shapeAdjustments.contamination.share;
      reasons.push(shapeAdjustments.contamination.reason);
      warn("contamination");
    }

    if (material === "composite" || material === "metallised") warn("laminate");
    if (problemPlastics.has(material)) warn("polymer");
    if (hasGlass && material === "ceramic") warn("ceramic");
    if (material === "battery") warn("battery");
    if (hasPetBottle && shape === "sleeve" && shapeGroup === "label") warn("sleeve");
    if (material === "coatedPaper" || material === "carton") warn("coated");
    if (material === "colouredPet" || material === "opaquePet") warn("colour");
    if (material === "compostable") warn("compostable");

    if (unspecifiedMaterials.has(sourceMaterial)) warn("unspecified");
    else specificGrams += grams;
    if (weightSource !== "estimated") knownWeightGrams += grams;
    totalGrams += grams;
    weightedShare += grams * share;

    return { ...part, share, reasons };
  });

  if (!pack.complete) warnings.push({ code: "incomplete", ...warningTypes.incomplete });

  const materialCoverage = totalGrams ? specificGrams / totalGrams : 0;
  const weightCoverage = totalGrams ? knownWeightGrams / totalGrams : 0;
  const confidenceScore = totalGrams
    ? (confidenceWeights.material * materialCoverage + confidenceWeights.weight * weightCoverage
      + (pack.complete ? confidenceWeights.complete : 0)) / 100
    : 0;
  const score = totalGrams ? weightedShare / totalGrams : null;
  return {
    score,
    grade: score === null ? null : gradeFor(score),
    totalGrams,
    recyclableGrams: weightedShare / 100,
    parts: gradedParts,
    warnings,
    confidence: {
      level: confidenceLevels.find(({ minimum }) => confidenceScore >= minimum)?.level ?? "low",
      score: confidenceScore,
      materialCoverage,
      weightCoverage,
      complete: Boolean(pack.complete),
    },
  };
}

export type GradeReport = ReturnType<typeof gradePack>;
