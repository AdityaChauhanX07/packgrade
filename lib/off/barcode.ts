export const productLookupInterval = 5_000;

export function parseBarcode(input: string): string | null {
  const barcode = input.trim();
  return /^[0-9]{6,14}$/.test(barcode) ? barcode : null;
}
