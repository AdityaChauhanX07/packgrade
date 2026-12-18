import type { Pack } from "./engine/grade";
import { isLookupError, lookupProduct } from "./off/client";
import type { Product } from "./off/product";
import { findProductSnapshot } from "./product-snapshots";
import { findSample } from "./samples";

export type PackLookup = {
  code: string;
  name: string;
  brands?: string;
  pack: Pack;
} & ({
  source: "demo" | "open-food-facts";
  capturedAt?: never;
  retryAfter?: never;
} | {
  source: "snapshot";
  capturedAt: string;
  retryAfter?: number;
});

function packDetails({ code, name, brands, parts, quantity, complete }: Product) {
  return { code, name, brands, pack: { parts, quantity, complete } };
}

export async function lookupPack(code: string): Promise<PackLookup | null> {
  const sample = findSample(code);
  if (sample) return {
    code: sample.code,
    name: sample.name,
    source: "demo",
    pack: sample,
  };

  try {
    const product = await lookupProduct(code);
    return product ? { ...packDetails(product), source: "open-food-facts" } : null;
  } catch (error) {
    if (!isLookupError(error) || (error.kind !== "unavailable" && error.kind !== "limited")) throw error;
    const saved = findProductSnapshot(code);
    if (!saved) throw error;
    return { ...packDetails(saved.product), source: "snapshot", capturedAt: saved.capturedAt, retryAfter: error.retryAfter };
  }
}
