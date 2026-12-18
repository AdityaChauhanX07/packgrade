import { parseBarcode, productLookupInterval } from "./barcode";
import { parseProduct, productFields, type Product } from "./product";
import { createOffReader, LookupError, packGradeUserAgent, type OffConnection } from "./request";

export { LookupError, isLookupError } from "./request";

export function createProductLookup(connection: OffConnection) {
  const read = createOffReader<Product | null>({
    ...connection,
    interval: productLookupInterval,
    timeout: 8_000,
    queueCapacity: 3,
    cacheCapacity: 512,
    cacheFor: (product) => (product ? 24 * 60 : 5) * 60 * 1000,
    urlFor(barcode) {
      const url = new URL(`https://world.openfoodfacts.org/api/v3/product/${barcode}`);
      url.searchParams.set("fields", productFields.join(","));
      url.searchParams.set("tags_lc", "en");
      url.searchParams.set("product_type", "food");
      return url;
    },
    parse: parseProduct,
    notFound: null,
  });

  return async function lookup(input: string) {
    const barcode = parseBarcode(input);
    if (!barcode) throw new LookupError("invalid");
    return read(barcode);
  };
}

const server = globalThis as typeof globalThis & { packGradeProductLookup?: ReturnType<typeof createProductLookup> };

export const lookupProduct = server.packGradeProductLookup ??=
  createProductLookup({ userAgent: packGradeUserAgent });
