import { describe, expect, it } from "vitest";
import { comparisonPath, parseComparisonCodes } from "../lib/compare";

describe("comparison codes", () => {
  it("keeps leading zeroes, trims pasted spaces and accepts demo codes", () => {
    const parsed = parseComparisonCodes([" DEMO-WATER ", "0012345678905", ""]);
    expect(parsed).toEqual({ codes: ["demo-water", "0012345678905"], error: null });
    expect(comparisonPath(parsed.codes)).toBe("/compare?code=demo-water&code=0012345678905");
  });

  it.each([
    { input: ["demo-water", "DEMO-WATER"], error: "different barcode" },
    { input: ["0012345678905", "bad-code"], error: "barcodes or demo pack codes" },
    { input: ["demo-water", "demo-cola", "demo-cookies", "demo-chips"], error: "up to 3" },
  ])("rejects $input", ({ input, error }) => {
    expect(parseComparisonCodes(input).error).toContain(error);
  });
});
