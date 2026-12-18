import { describe, expect, it } from "vitest";
import { parseBarcode } from "../lib/off/barcode";

describe("parseBarcode", () => {
  it.each(["123456", "01234567890123"])("accepts %s without changing any digits", (barcode) => {
    expect(parseBarcode(barcode)).toBe(barcode);
  });

  it("trims pasted whitespace", () => {
    expect(parseBarcode("  001234567890\n")).toBe("001234567890");
  });

  it.each(["", "12345", "012345678901234", "123-456", "１２３４５６", "123456/a"])(
    "rejects %j",
    (input) => {
      expect(parseBarcode(input)).toBeNull();
    },
  );
});
