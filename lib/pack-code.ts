import { parseBarcode } from "./off/barcode";
import { findSample } from "./samples";

export function parsePackCode(value: string) {
  const code = value.trim().toLowerCase();
  return findSample(code)?.code ?? parseBarcode(code);
}
