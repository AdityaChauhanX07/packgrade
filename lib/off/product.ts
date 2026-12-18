import type { Pack, PackagingPart } from "../engine/grade";
import { positiveNumber } from "../engine/weights";
import { parseBarcode } from "./barcode";

export const productFields = ["code", "product_name", "brands", "quantity", "packagings", "packagings_complete", "categories_tags"];

export type Product = Pack & {
  code: string;
  name: string;
  brands: string | undefined;
  categories: string[];
};

function record(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined;
}

function text(value: unknown) {
  return typeof value === "string" ? value.trim() || undefined : undefined;
}

function taxon(value: unknown) {
  return text(value) ?? text(record(value)?.id);
}

export function parseCategoryTag(value: unknown) {
  const tag = taxon(value)?.toLowerCase();
  return tag && /^[a-z]{2}:[a-z0-9]+(?:-[a-z0-9]+)*$/.test(tag) ? tag : undefined;
}

function readPart(value: unknown): PackagingPart[] {
  const part = record(value);
  if (!part) return [];

  const shape = taxon(part.shape);
  const material = taxon(part.material);
  const specified = positiveNumber(part.weight_specified);
  const measured = positiveNumber(part.weight_measured);
  const weight = positiveNumber(part.weight);
  if (!shape && !material && !specified && !measured && !weight) return [];

  return [{
    shape, material,
    recycling: taxon(part.recycling),
    number_of_units: positiveNumber(part.number_of_units),
    quantity_per_unit: text(part.quantity_per_unit),
    weight_specified: specified,
    weight_measured: measured,
    weight,
  }];
}

export function parseProductRecord(value: unknown, barcode?: string): Product | undefined {
  const product = record(value);
  if (!product) return undefined;
  const returnedCode = text(product.code);
  const code = (returnedCode && parseBarcode(returnedCode)) || barcode;
  if (!code) return undefined;
  const categories = Array.isArray(product.categories_tags) ? product.categories_tags : product.categories;
  return {
    code,
    name: text(product.product_name) ?? `Product ${code}`,
    brands: text(product.brands),
    quantity: text(product.quantity),
    categories: Array.isArray(categories)
      ? Array.from(new Set(categories.flatMap((value) => parseCategoryTag(value) ?? [])))
      : [],
    complete: product.packagings_complete === 1 || product.packagings_complete === "1"
      || product.packagings_complete === true,
    parts: Array.isArray(product.packagings) ? product.packagings.flatMap(readPart) : [],
  };
}

// Undefined means the response is invalid. Null means the product is absent.
export function parseProduct(body: unknown, barcode: string): Product | null | undefined {
  const response = record(body);
  return parseProductRecord(response?.product, barcode) ?? (response?.status === 0 ? null : undefined);
}
