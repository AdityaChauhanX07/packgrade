import { gradePack, type GradedPart, type Pack, type PackagingPart } from "./grade";
import { plastics, unspecifiedMaterials } from "./materials";

type Kind = "drop-in" | "redesign";
type Swap = Pick<PackagingPart, "material" | "shape"> & { label: string; kind: Kind };
export type PartSwap = Pick<PackagingPart, "material" | "shape"> & { partIndex: number };
type Candidate = Swap & PartSwap;

type Outcome = {
  score: number;
  grade: NonNullable<ReturnType<typeof gradePack>["grade"]>;
  recyclableGrams: number;
};

type Fix = Candidate & Outcome & { gain: number };

const pp = "en:pp-5-polypropylene";
const pe = "en:pe-7-polyethylene";
const hdpe = "en:hdpe-2-high-density-polyethylene";
const clearPet = "en:pet-transparent";

const aluminiumAndPlastics = [
  { material: hdpe, kind: "drop-in", label: "HDPE closure" },
  { material: pp, kind: "drop-in", label: "PP closure" },
] satisfies Swap[];

function candidates(part: GradedPart): Swap[] {
  const { material, shape, shapeGroup, share } = part;
  if (share >= 70 || material === "unknown" || material === "carton"
      || material === "battery" || shapeGroup === "small") return [];

  if (shapeGroup === "label") {
    return [
      { material: pp, kind: "drop-in", label: shape === "sleeve" ? "PP sleeve" : "PP label" },
      { material: pe, kind: "drop-in", label: shape === "sleeve" ? "PE sleeve" : "PE label" },
    ];
  }
  if (shapeGroup === "flexible") {
    return [
      { material: pp, kind: "drop-in", label: "Mono-material PP film" },
      { material: pe, kind: "drop-in", label: "Mono-material PE film" },
      { material: "en:paper", shape: "en:wrapper", kind: "redesign", label: "Paper-based wrapper" },
    ];
  }
  if (material === "coatedPaper") {
    return [
      { material: "en:paper", kind: "drop-in", label: "Paper with a repulpable water-based barrier" },
      { material: "en:cardboard", kind: "redesign", label: "Cardboard" },
    ];
  }
  if (material === "ceramic" || material === "specialGlass") {
    return [{ material: "en:clear-glass", kind: "redesign", label: "Container glass" }];
  }
  if (shapeGroup === "closure" && (material === "foil" || plastics.has(material))) {
    return aluminiumAndPlastics;
  }
  if (shape === "bottle" && plastics.has(material)) {
    return [
      { material: clearPet, kind: "drop-in", label: "Clear PET bottle" },
      { material: hdpe, kind: "drop-in", label: "HDPE bottle" },
    ];
  }
  if ((shape === "tray" || shape === "pot") && plastics.has(material)) {
    return [
      { material: pp, kind: "drop-in", label: shape === "tray" ? "PP tray" : "PP pot" },
      { material: clearPet, kind: "drop-in", label: shape === "tray" ? "Clear PET tray" : "Clear PET pot" },
      { material: "en:cardboard", kind: "redesign", label: "Moulded fibre or cardboard" },
    ];
  }
  if (shapeGroup === "rigid" && (material === "composite" || material === "metallised")) {
    return [
      { material: pp, kind: "drop-in", label: "Rigid PP" },
      { material: "en:cardboard", kind: "redesign", label: "Cardboard" },
    ];
  }
  return [];
}

function instructions(part: GradedPart) {
  if (part.material === "battery") return "Make the battery removable and add take-back instructions.";
  if (part.material === "carton") return "Consider a different format if dedicated carton collection is unavailable.";
  if (part.shapeGroup === "small") return "Consider removing the small component or keeping it attached.";
  if (unspecifiedMaterials.has(part.material)) return "Specify the material before committing to a change.";
  return null;
}

export function holdEstimatedWeights(pack: Pack, gradedParts: readonly GradedPart[]): Pack {
  const parts = [...pack.parts];
  for (const part of gradedParts) {
    if (part.weightSource === "estimated") {
      parts[part.index] = { ...parts[part.index], estimatedUnitGrams: part.unitGrams };
    }
  }
  return { ...pack, parts };
}

export function applySwaps(pack: Pack, swaps: readonly PartSwap[]): Pack {
  const parts = [...pack.parts];
  for (const { partIndex, material, shape } of swaps) {
    parts[partIndex] = { ...parts[partIndex], material, ...(shape ? { shape } : {}) };
  }
  return { ...pack, parts };
}

export function planFixes(pack: Pack) {
  const before = gradePack(pack);
  const options: Fix[] = [];
  const advice: { partIndex: number; message: string }[] = [];

  if (before.score === null) return { before, options, advice, dropIns: [], after: null };

  // Keep the baseline mass fixed, including estimates, so each gain isolates a material change.
  const baseline = holdEstimatedWeights(pack, before.parts);

  function regrade(swaps: Candidate[]): Outcome | null {
    const { score, grade, recyclableGrams } = gradePack(applySwaps(baseline, swaps));
    return score !== null && grade ? { score, grade, recyclableGrams } : null;
  }

  for (const part of before.parts) {
    const message = instructions(part);
    if (message) advice.push({ partIndex: part.index, message });
    for (const swap of candidates(part)) {
      const candidate = { ...swap, partIndex: part.index };
      const outcome = regrade([candidate]);
      if (!outcome) continue;

      const gain = outcome.score - before.score;
      if (gain >= 0.5 - Number.EPSILON * 100) options.push({ ...candidate, ...outcome, gain });
    }
  }

  options.sort((a, b) => a.kind === b.kind ? b.gain - a.gain : a.kind === "drop-in" ? -1 : 1);
  const bestByPart = new Map<number, Fix>();
  for (const fix of options) {
    if (fix.kind === "drop-in" && !bestByPart.has(fix.partIndex)) bestByPart.set(fix.partIndex, fix);
  }
  const dropIns = [...bestByPart.values()];
  return { before, options, advice, dropIns, after: dropIns.length ? regrade(dropIns) : null };
}
