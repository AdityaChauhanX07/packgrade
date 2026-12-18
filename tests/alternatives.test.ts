import { describe, expect, it, vi } from "vitest";
import { GET } from "../app/api/alternatives/route";
import { findAlternatives } from "../lib/alternatives";
import { parseProductRecord, type Product } from "../lib/off/product";
import { createProductSearch } from "../lib/off/search";

const source: Product = {
  code: "12345678",
  name: "Hazelnut spread",
  brands: undefined,
  categories: ["en:foods", "en:chocolate-spreads", "en:hazelnut-spreads"],
  quantity: "400 g e",
  complete: true,
  parts: [{ shape: "en:jar", material: "en:pet-opaque", weight_specified: 20 }],
};

function candidate(code: string, fields?: Partial<Product>): Product {
  return {
    ...source,
    code,
    quantity: "360 gram",
    parts: [{ shape: "en:jar", material: "en:glass", weight_specified: 100 }],
    ...fields,
  };
}

function categoryWith(products: Product[]) {
  return vi.fn(async () => ({ products, partial: false }));
}

describe("comparable alternatives", () => {
  it("ranks strong same-category improvements and excludes incomparable or low-confidence packs", async () => {
    const search = categoryWith([
      candidate("00012345678"),
      candidate("12345679", { categories: ["en:chocolate-spreads"] }),
      candidate("12345680", { quantity: "350 ml" }),
      candidate("12345681", { quantity: "650 g" }),
      candidate("12345682", { quantity: "2 x 200 g" }),
      candidate("12345683", { quantity: undefined }),
      candidate("12345684", { parts: [] }),
      candidate("12345685", { parts: source.parts }),
      candidate("12345670", { categories: ["en:hazelnut-spreads", "en:honeys"] }),
      candidate("12345686", {
        complete: false,
        parts: [{ material: "en:glass", estimatedUnitGrams: 4 }, { estimatedUnitGrams: 6 }],
      }),
      candidate("12345687", {
        parts: [{ shape: "en:bottle", material: "en:pet-1-polyethylene-terephthalate", weight_specified: 16 }],
      }),
      candidate("12345688"),
      candidate("0012345688"),
    ]);

    const response = await findAlternatives(source, { search });
    expect(search.mock.calls).toEqual([["en:hazelnut-spreads"]]);
    expect(response).toMatchObject({
      state: "matches",
      category: "en:hazelnut-spreads",
      confidence: "high",
      matches: [
        { code: "12345688", grade: "A", score: 100, gain: 70, confidence: "high", nonRecyclableGrams: 0 },
        { code: "12345687", grade: "B", score: 90, gain: 60, confidence: "high" },
      ],
    });
    if (response.state === "matches") expect(response.matches[1].nonRecyclableGrams).toBeCloseTo(1.6);
  });

  it("requires a five-point improvement and limits the response to six options", async () => {
    const baseline = candidate("12345676", {
      parts: [{ shape: "en:bottle", material: "en:pet-1-polyethylene-terephthalate", weight_specified: 10 }],
    });
    const barelyBetter = candidate("12345674", {
      parts: [
        { shape: "en:bottle", material: "en:pet-1-polyethylene-terephthalate", weight_specified: 51 },
        { shape: "en:jar", material: "en:glass", weight_specified: 49 },
      ],
    });
    const choices = Array.from({ length: 8 }, (_, index) => candidate(`9876543${index}`));
    const response = await findAlternatives(baseline, { search: categoryWith([barelyBetter, ...choices]) });
    if (response.state !== "matches") throw new Error("Expected alternatives");
    expect(response.matches).toHaveLength(6);
    expect(response.matches.every((match) => match.gain === 10)).toBe(true);
  });

  it("tries the next recorded category when the first one has no matches", async () => {
    const search = vi.fn(async (category: string) => ({
      products: category === "en:hazelnut-spreads" ? [] : [candidate("12345679")],
      partial: false,
    }));
    expect(await findAlternatives(source, { search })).toMatchObject({ state: "matches", category: "en:chocolate-spreads" });
    expect(search.mock.calls).toEqual([["en:hazelnut-spreads"], ["en:chocolate-spreads"]]);
  });

  it("checks at most three specific categories and skips general food tags", async () => {
    const search = categoryWith([]);
    expect(await findAlternatives({
      ...source,
      categories: ["en:foods", "en:spreads", "en:chocolate-spreads", "en:nut-spreads", "en:hazelnut-spreads", "en:cocoa-and-hazelnuts-spreads"],
    }, { search })).toEqual({ state: "no-match" });
    expect(search.mock.calls).toEqual([["en:cocoa-and-hazelnuts-spreads"], ["en:hazelnut-spreads"], ["en:nut-spreads"]]);
  });

  it("does not use broad confectionery-spread tags to suggest a different kind of spread", async () => {
    const search = categoryWith([candidate("12345679", { categories: ["en:confectionary-based-spreads", "en:honeys"] })]);
    const categories = [...source.categories, "en:confectionary-based-spreads"];
    expect(await findAlternatives({ ...source, categories }, { search })).toEqual({ state: "no-match" });
    expect(search.mock.calls).toEqual([["en:hazelnut-spreads"], ["en:chocolate-spreads"]]);
  });

  it.each([
    { input: { quantity: "1 piece" }, state: "no-size" },
    { input: { categories: ["en:foods"] }, state: "no-category" },
    { input: { parts: [] }, state: "no-grade" },
    { input: { parts: [{ shape: "en:jar", material: "en:glass" }] }, state: "high-score" },
  ])("returns $state without a search", async ({ input, state }) => {
    const search = categoryWith([]);
    expect(await findAlternatives({ ...source, ...input }, { search })).toEqual({ state });
    expect(search).not.toHaveBeenCalled();
  });
});

describe("category input", () => {
  it("reads both barcode and indexed category fields", () => {
    expect(parseProductRecord({ code: source.code, categories_tags: ["en:colas", { id: "en:cola-drinks" }, "en:invalid \"query"] })?.categories)
      .toEqual(["en:colas", "en:cola-drinks"]);
    expect(parseProductRecord({ code: source.code, categories: ["en:soft-drinks"] })?.categories).toEqual(["en:soft-drinks"]);
  });

  it("searches the dedicated category field with a validated filter", async () => {
    const request = vi.fn<typeof fetch>().mockImplementation(async () => Response.json({ hits: [] }));
    const search = createProductSearch({ userAgent: () => "PackGrade/0.1 (tests@example.invalid)", request });
    await search("en:chocolate-spreads", "category");
    const query = new URL(String(request.mock.calls[0][0])).searchParams;
    expect(query.get("q")).toBe('categories:"en:chocolate-spreads"');
    expect(query.get("sort_by")).toBe("-unique_scans_n");
    expect(query.getAll("fields")).toContain("categories");
    await expect(search('en:colas" OR *', "category")).rejects.toMatchObject({ status: 400 });
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("rejects an invalid barcode without a live lookup", async () => {
    const response = await GET(new Request("http://localhost/api/alternatives?code=demo-water"));
    expect(response.status).toBe(400);
  });
});
