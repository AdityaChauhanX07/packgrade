import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "../app/api/search/route";
import { packGradeUserAgent } from "../lib/off/request";
import { createProductSearch, parseSearchQuery } from "../lib/off/search";

const hits = {
  hits: [
    { code: "0012345678905", product_name: "Soda", packagings: [{ shape: "en:bottle", material: "en:pet-transparent" }] },
    { code: "0012345678905", product_name: "Duplicate" },
    { code: "01234567", product_name: "Cookies" },
    { code: "//example.test", product_name: "Invalid barcode" },
  ],
};

function fixture() {
  const request = vi.fn<typeof fetch>().mockImplementation(async () => Response.json(hits));
  const search = createProductSearch({ request, userAgent: () => "PackGrade/0.1 (tests@example.invalid)" });
  return { request, search };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

it("uses the PackGrade site for contact when no valid override is configured", () => {
  vi.stubEnv("OFF_USER_AGENT", undefined);
  expect(packGradeUserAgent()).toBe("PackGrade/0.1 (https://packgrade-arbiter.vercel.app)");
  vi.stubEnv("OFF_USER_AGENT", "PackGrade/0.1 (team@example.invalid)");
  expect(packGradeUserAgent()).toBe("PackGrade/0.1 (team@example.invalid)");
});

describe("product names", () => {
  it("normalises name words and removes Lucene operators", () => {
    expect(parseSearchQuery('  Coca-Cola: (Zero*)  ')).toBe("coca cola zero");
    expect(parseSearchQuery("Crème brûlée")).toBe("crème brûlée");
    expect(parseSearchQuery("**")).toBeNull();
    expect(parseSearchQuery("a".repeat(81))).toBeNull();
  });

  it("reports invalid input without calling Open Food Facts", async () => {
    const { request, search } = fixture();
    await expect(search("a")).rejects.toMatchObject({ status: 400 });
    expect(request).not.toHaveBeenCalled();
    const response = await GET(new Request("http://localhost/api/search?q=*"));
    expect(response.status).toBe(400);
  });

  it("reads indexed packaging from the dedicated Search API and preserves leading zeros", async () => {
    const { request, search } = fixture();
    const { products } = await search("Coca Cola");
    expect(products.map(({ code, parts }) => [code, parts.length])).toEqual([
      ["0012345678905", 1], ["01234567", 0],
    ]);
    const [url, init] = request.mock.calls[0];
    const endpoint = new URL(String(url));
    expect(endpoint.origin + endpoint.pathname).toBe("https://search.openfoodfacts.org/search");
    expect(endpoint.searchParams.get("q")).toBe("coca cola");
    expect(endpoint.searchParams.getAll("fields")).toContain("packagings");
    expect(new Headers(init?.headers).get("User-Agent")).toBe("PackGrade/0.1 (tests@example.invalid)");
  });

  it("shares and caches equivalent searches for six hours", async () => {
    vi.useFakeTimers();
    const { request, search } = fixture();
    await Promise.all([search(" Coca-Cola "), search("coca cola")]);
    expect(request).toHaveBeenCalledTimes(1);

    vi.setSystemTime(Date.now() + 6 * 60 * 60 * 1000);
    await search("coca cola");
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("spaces distinct searches at an eight-per-minute rate", async () => {
    vi.useFakeTimers();
    const { request, search } = fixture();
    const reads = Promise.all([search("soda"), search("cookies")]);
    await expect(search("chocolate")).rejects.toMatchObject({ status: 429, retryAfter: 8 });
    expect(request).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(7_499);
    expect(request).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    await reads;
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("does not turn an upstream error into an empty search", async () => {
    const { request, search } = fixture();
    request.mockResolvedValueOnce(Response.json({ errors: [{ message: "Search error" }] }));
    await expect(search("coca cola")).rejects.toMatchObject({ status: 503 });
  });
});
