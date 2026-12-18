import { afterEach, describe, expect, it, vi } from "vitest";
import { gradePack } from "../lib/engine/grade";
import { createProductLookup, isLookupError } from "../lib/off/client";
import { parseProduct } from "../lib/off/product";
import nutella from "./fixtures/open-food-facts/3017620422003.json";
import cola from "./fixtures/open-food-facts/5449000000996.json";
import colaLight from "./fixtures/open-food-facts/5000112548167.json";

const barcode = "0123456789012";
const agent = "PackGrade/0.1 (tests@example.invalid)";
const packResponse = {
  status: "success",
  product: {
    code: barcode,
    product_name: "Sparkling water",
    brands: "Example",
    quantity: "500 ml",
    packagings_complete: 1,
    packagings: [
      { shape: { id: "en:bottle", lc_name: "Bottle" }, material: { id: "en:pet-transparent" }, weight_measured: "20" },
      { shape: "en:bottle-cap", material: "en:hdpe-2-high-density-polyethylene", weight_specified: 2 },
    ],
  },
};

function fixture() {
  const request = vi.fn<typeof fetch>().mockImplementation(async () => Response.json(packResponse));
  const lookup = createProductLookup({ request, userAgent: () => agent });
  return { lookup, request };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("Open Food Facts packaging", () => {
  it("reads v3 tags and v2 strings into the same report", () => {
    const pack = parseProduct(packResponse, barcode);
    expect(pack).toMatchObject({ code: barcode, name: "Sparkling water", quantity: "500 ml", complete: true });
    expect(pack?.parts).toMatchObject([
      { shape: "en:bottle", material: "en:pet-transparent", weight_measured: 20 },
      { shape: "en:bottle-cap", material: "en:hdpe-2-high-density-polyethylene", weight_specified: 2 },
    ]);
    expect(pack && gradePack(pack)).toMatchObject({ grade: "A", totalGrams: 22, score: 100 });
  });

  it("keeps products with no usable packaging fields ungraded", () => {
    const pack = parseProduct({ product: {
      product_name: "Crackers",
      packagings_complete: "0",
      packagings: [null, {}, { shape: { lc_name: "Tray" }, weight: "unknown" }],
    } }, barcode);
    expect(pack).toMatchObject({ code: barcode, name: "Crackers", complete: false, parts: [] });
    expect(pack && gradePack(pack).grade).toBeNull();
  });

  it("distinguishes a legacy not-found response from a malformed response", () => {
    expect(parseProduct({ status: 0 }, barcode)).toBeNull();
    expect(parseProduct({ status: "success" }, barcode)).toBeUndefined();
  });

  it.each([
    { saved: nutella, grade: "E", share: 26.67, parts: 2, confidence: "low" },
    { saved: cola, grade: "A", share: 100, parts: 1, confidence: "medium" },
    { saved: colaLight, grade: "B", share: 90, parts: 1, confidence: "medium" },
  ])("grades stored Open Food Facts response $saved.code", ({ saved, grade, share, parts, confidence }) => {
    const pack = parseProduct(saved, saved.code);
    if (!pack) throw new Error(`No product for ${saved.code}`);
    const report = gradePack(pack);
    expect(pack.complete).toBe(Boolean(saved.product.packagings_complete));
    expect(report.grade).toBe(grade);
    expect(report.score).toBeCloseTo(share);
    expect(report.parts).toHaveLength(parts);
    expect(report.confidence.level).toBe(confidence);
  });
});

describe("Open Food Facts lookup", () => {
  it("requests the v3 food product with a contact User-Agent and a timeout", async () => {
    const { lookup, request } = fixture();
    await lookup(`  ${barcode}  `);
    const [url, init] = request.mock.calls[0];
    expect(String(url).split("?")[0]).toBe(`https://world.openfoodfacts.org/api/v3/product/${barcode}`);
    const query = new URL(String(url)).searchParams;
    expect(query.get("fields")?.split(",")).toContain("packagings_complete");
    expect(query.get("tags_lc")).toBe("en");
    expect(query.get("product_type")).toBe("food");
    expect(new Headers(init?.headers).get("User-Agent")).toBe(agent);
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it("rejects invalid barcodes before making a request", async () => {
    const { lookup, request } = fixture();
    await expect(lookup("3017620/422003")).rejects.toMatchObject({ kind: "invalid", status: 400 });
    expect(request).not.toHaveBeenCalled();
  });

  it("reports missing User-Agent configuration without sending a request", async () => {
    const { request } = fixture();
    const lookup = createProductLookup({ request, userAgent: () => " " });
    await expect(lookup(barcode)).rejects.toMatchObject({ kind: "unconfigured", status: 503 });
    expect(request).not.toHaveBeenCalled();
  });

  it("shares concurrent misses and caches the product for 24 hours", async () => {
    vi.useFakeTimers();
    const { lookup, request } = fixture();
    await Promise.all([lookup(barcode), lookup(barcode)]);
    await lookup(barcode);
    expect(request).toHaveBeenCalledTimes(1);

    vi.setSystemTime(Date.now() + 24 * 60 * 60 * 1000);
    await lookup(barcode);
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("caches a 404 briefly without treating it as downtime", async () => {
    vi.useFakeTimers();
    const { lookup, request } = fixture();
    request.mockImplementation(async () => new Response(null, { status: 404 }));
    await expect(lookup(barcode)).resolves.toBeNull();
    await expect(lookup(barcode)).resolves.toBeNull();
    expect(request).toHaveBeenCalledTimes(1);

    vi.setSystemTime(Date.now() + 5 * 60 * 1000);
    await expect(lookup(barcode)).resolves.toBeNull();
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("spaces out distinct requests and bounds the queue", async () => {
    vi.useFakeTimers();
    const { lookup, request } = fixture();
    const reads = Promise.all([lookup("111111"), lookup("222222"), lookup("333333")]);
    await expect(lookup("444444")).rejects.toMatchObject({ status: 429, retryAfter: 5 });
    expect(request).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(4_999);
    expect(request).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(request).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(5_000);
    await reads;
    expect(request).toHaveBeenCalledTimes(3);
  });

  it.each([[429, "limited"], [503, "unavailable"]] as const)(
    "honours the retry window on HTTP %s",
    async (status, kind) => {
      vi.useFakeTimers();
      const { lookup, request } = fixture();
      request.mockResolvedValueOnce(new Response(null, { status, headers: { "Retry-After": "30" } }));
      await expect(lookup(barcode)).rejects.toMatchObject({ kind, status, retryAfter: 30 });
      await expect(lookup("222222")).rejects.toMatchObject({ kind, status, retryAfter: 30 });
      expect(request).toHaveBeenCalledTimes(1);

      vi.setSystemTime(Date.now() + 30_000);
      await expect(lookup(barcode)).resolves.toMatchObject({ code: barcode });
      expect(request).toHaveBeenCalledTimes(2);
    },
  );

  it("surfaces network errors without caching them or blocking the next read", async () => {
    vi.useFakeTimers();
    const { lookup, request } = fixture();
    request.mockRejectedValueOnce(new TypeError("fetch failed"));
    await expect(lookup(barcode)).rejects.toMatchObject({ kind: "unavailable", status: 503 });
    const retry = lookup(barcode);
    await vi.advanceTimersByTimeAsync(5_000);
    await expect(retry).resolves.toMatchObject({ code: barcode });
  });

  it("reports an unreadable upstream payload as unavailable", async () => {
    const { lookup, request } = fixture();
    request.mockResolvedValueOnce(new Response("<!doctype html>"));
    await expect(lookup(barcode)).rejects.toMatchObject({ kind: "unavailable", status: 503 });
  });

  it("recognises lookup errors across independently loaded route modules", async () => {
    vi.resetModules();
    const { LookupError } = await import("../lib/off/client");
    expect(isLookupError(new LookupError("limited", 10))).toBe(true);
    expect(isLookupError(new Error("Unexpected failure"))).toBe(false);
  });
});
