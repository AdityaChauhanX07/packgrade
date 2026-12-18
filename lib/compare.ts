import { parsePackCode } from "./pack-code";

export const compareLimit = 3;

export function parseComparisonCodes(inputs: readonly string[]) {
  const submitted = inputs.map((code) => code.trim()).filter(Boolean);
  const codes = [...new Set(submitted.map(parsePackCode))];
  if (submitted.length > compareLimit) {
    return { error: `Choose up to ${compareLimit} products to compare.`, codes: submitted.slice(0, compareLimit) };
  }
  if (codes.some((code) => code === null)) {
    return { error: "Use product barcodes or demo pack codes.", codes: submitted };
  }
  if (codes.length !== submitted.length) {
    return { error: "Choose a different barcode for each product.", codes: submitted };
  }
  return { codes: codes.filter((code): code is string => code !== null), error: null };
}

export function comparisonPath(codes: readonly string[]) {
  const query = new URLSearchParams();
  for (const code of codes) query.append("code", code);
  return `/compare?${query}`;
}
