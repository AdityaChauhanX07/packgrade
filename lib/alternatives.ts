import { gradePack, type Grade, type GradeReport } from "./engine/grade";
import { parseQuantity, type Quantity } from "./engine/weights";
import type { Product } from "./off/product";
import { searchCategoryProducts } from "./off/search";

export const minimumGain = 5;
export const sizeTolerance = 25;

const broadCategories = new Set([
  "en:foods",
  "en:beverages",
  "en:beverages-and-beverages-preparations",
  "en:non-alcoholic-beverages",
  "en:plant-based-foods",
  "en:plant-based-foods-and-beverages",
  "en:breakfasts",
  "en:groceries",
  "en:snacks",
  "en:desserts",
  "en:spreads",
  "en:sweet-spreads",
  "en:confectionary-based-spreads",
]);

type Confidence = GradeReport["confidence"]["level"];

type Alternative = {
  code: string;
  name: string;
  quantity: string;
  grade: Grade;
  score: number;
  gain: number;
  confidence: Exclude<Confidence, "low">;
  nonRecyclableGrams: number;
};

export type Alternatives =
  | { state: "matches"; category: string; confidence: Confidence; matches: Alternative[] }
  | { state: "no-match" | "no-category" | "no-size" | "no-grade" | "high-score" };

type CategorySearch = (tag: string) => Promise<{ products: Product[]; partial: boolean }>;

function packSize(quantity: Product["quantity"]) {
  return parseQuantity(quantity
    ?.replace(/\s*(?:℮|e)\s*$/i, "")
    .replace(/kilograms?$/i, "kg")
    .replace(/milligrams?$/i, "mg")
    .replace(/grams?$/i, "g")
    .replace(/millilit(?:re|er)s?$/i, "ml")
    .replace(/centilit(?:re|er)s?$/i, "cl")
    .replace(/lit(?:re|er)s?$/i, "l"));
}

function comparableSize(reference: Quantity, candidate: Quantity | undefined) {
  if (!candidate || reference.unit !== candidate.unit || reference.units !== candidate.units) return false;
  return Math.abs(candidate.amount / reference.amount - 1) <= sizeTolerance / 100;
}

function equivalentBarcode(code: string) {
  return code.replace(/^0+/, "");
}

function rankAlternatives(
  source: Product, category: string, sourceCategories: readonly string[], size: Quantity, score: number,
  candidates: readonly Product[],
): Alternative[] {
  const seen = new Set([equivalentBarcode(source.code)]);
  return candidates.flatMap((candidate) => {
    const key = equivalentBarcode(candidate.code);
    if (seen.has(key) || !candidate.categories.includes(category) || !candidate.quantity
        || !comparableSize(size, packSize(candidate.quantity))) return [];
    if (sourceCategories.length > 1 && !sourceCategories.some((other) => other !== category && candidate.categories.includes(other))) {
      return [];
    }

    const report = gradePack(candidate);
    if (report.score === null || report.grade === null || report.confidence.level === "low") return [];
    const candidateScore = Math.min(100, report.score);
    const gain = candidateScore - score;
    if (gain < minimumGain - Number.EPSILON * 100) return [];

    seen.add(key);
    return [{
      code: candidate.code,
      name: candidate.name,
      quantity: candidate.quantity,
      grade: report.grade,
      score: candidateScore,
      confidence: report.confidence.level,
      gain,
      nonRecyclableGrams: Math.max(0, report.totalGrams - report.recyclableGrams),
    }];
  }).sort((a, b) => b.gain - a.gain || a.nonRecyclableGrams - b.nonRecyclableGrams).slice(0, 6);
}

export async function findAlternatives(source: Product, {
  search = searchCategoryProducts,
  startedAt = Date.now(),
}: {
  search?: CategorySearch;
  startedAt?: number;
} = {}): Promise<Alternatives> {
  const baseline = gradePack(source);
  if (baseline.score === null) return { state: "no-grade" };
  if (baseline.score > 100 - minimumGain) return { state: "high-score" };

  const size = packSize(source.quantity);
  if (!size) return { state: "no-size" };

  const categories = source.categories.filter((tag) => tag.startsWith("en:") && !broadCategories.has(tag)).reverse().slice(0, 3);
  if (!categories.length) return { state: "no-category" };

  // Leave time for a slow upstream read without extending the hosting function past its limit.
  const stopSearching = startedAt + 25_000;
  for (const category of categories) {
    const { products } = await search(category);
    const matches = rankAlternatives(source, category, categories, size, baseline.score, products);
    if (matches.length) {
      return { state: "matches", category, confidence: baseline.confidence.level, matches };
    }
    if (Date.now() >= stopSearching) break;
  }

  return { state: "no-match" };
}
