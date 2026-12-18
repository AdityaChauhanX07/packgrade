import { productFields, parseCategoryTag, parseProductRecord, type Product } from "./product";
import { createOffReader, LookupError, packGradeUserAgent, type OffConnection } from "./request";

export const searchLimit = 12;
export const searchQueryLimit = 80;
const categoryLimit = 40;
const categoryPrefix = "categories:";

export function parseSearchQuery(input: string) {
  const query = input.normalize("NFKC").trim().replace(/\s+/g, " ");
  if (query.length > searchQueryLimit) return null;
  // Search accepts Lucene expressions. Send product-name words only.
  const words = query.match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}]*/gu)?.join(" ").toLowerCase();
  return words && words.length >= 2 ? words : null;
}

type SearchResponse = { products: Product[]; partial: boolean };

function parseSearch(body: unknown, query: string): SearchResponse | undefined {
  if (!body || typeof body !== "object" || !("hits" in body) || !Array.isArray(body.hits)) return undefined;
  const hits = new Map<string, Product>();
  for (const hit of body.hits) {
    const product = parseProductRecord(hit);
    if (product && !hits.has(product.code)) hits.set(product.code, product);
  }
  return {
    products: [...hits.values()].slice(0, query.startsWith(categoryPrefix) ? categoryLimit : searchLimit),
    partial: "timed_out" in body && body.timed_out === true,
  };
}

export function createProductSearch(connection: OffConnection) {
  const read = createOffReader<SearchResponse>({
    ...connection,
    interval: 7_500,
    timeout: 10_000,
    queueCapacity: 2,
    cacheCapacity: 128,
    cacheFor: () => 6 * 60 * 60 * 1000,
    urlFor(query) {
      const url = new URL("https://search.openfoodfacts.org/search");
      const filtered = query.startsWith(categoryPrefix);
      url.searchParams.set("q", query);
      url.searchParams.set("page_size", String(filtered ? categoryLimit : searchLimit));
      url.searchParams.set("langs", "en");
      for (const field of productFields) {
        if (field !== "categories_tags") url.searchParams.append("fields", field);
      }
      if (filtered) {
        url.searchParams.append("fields", "categories");
        url.searchParams.set("sort_by", "-unique_scans_n");
      }
      return url;
    },
    parse: parseSearch,
  });
  return async function search(input: string, mode: "name" | "category" = "name") {
    if (mode === "category") {
      const tag = parseCategoryTag(input);
      if (!tag) throw new LookupError("invalid-search");
      return read(`${categoryPrefix}"${tag}"`);
    }
    const query = parseSearchQuery(input);
    if (!query) throw new LookupError("invalid-search");
    return read(query);
  };
}

const server = globalThis as typeof globalThis & { packGradeProductSearch?: ReturnType<typeof createProductSearch> };

export const searchProducts = server.packGradeProductSearch ??=
  createProductSearch({ userAgent: packGradeUserAgent });

export function searchCategoryProducts(tag: string) {
  return searchProducts(tag, "category");
}
