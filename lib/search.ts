import { gradePack, type GradeReport } from "./engine/grade";
import { searchProducts } from "./off/search";
import type { LookupError } from "./off/request";

export type SearchMatch = {
  code: string;
  name: string;
  brands?: string;
  quantity?: string | null;
  grade: GradeReport["grade"];
  score: GradeReport["score"];
  confidence: GradeReport["confidence"]["level"];
};

export async function findProductNames(query: string) {
  const { products, partial } = await searchProducts(query);
  const matches: SearchMatch[] = products.map((product) => {
    const report = gradePack(product);
    return {
      code: product.code,
      name: product.name,
      brands: product.brands,
      quantity: product.quantity,
      grade: report.grade,
      score: report.score,
      confidence: report.confidence.level,
    };
  });
  return { matches, partial };
}

export function searchErrorMessage(error: LookupError) {
  if (error.kind === "limited") return "Product search is busy. Please try again shortly.";
  if (error.kind === "unconfigured") return "Product search is awaiting configuration.";
  return error.message;
}
