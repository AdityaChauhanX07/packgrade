import type { Pack } from "./engine/grade";
import { lookupProduct } from "./off/client";
import { findSample } from "./samples";

export type PackSource = "demo" | "open-food-facts";

export type PackLookup = {
  code: string;
  name: string;
  brands?: string;
  source: PackSource;
  pack: Pack;
};

export async function lookupPack(code: string): Promise<PackLookup | null> {
  const sample = findSample(code);
  if (sample) return {
    code: sample.code,
    name: sample.name,
    source: "demo",
    pack: sample,
  };

  const product = await lookupProduct(code);
  if (!product) return null;
  const { code: barcode, name, brands, parts, quantity, complete } = product;
  return { code: barcode, name, brands, source: "open-food-facts", pack: { parts, quantity, complete } };
}
