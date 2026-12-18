import captures from "../data/product-snapshots.json";
import { parseProductRecord } from "./off/product";

const snapshots = captures.flatMap(({ capturedAt, product: record }) => {
  const product = parseProductRecord(record);
  return product?.parts.length && Number.isFinite(Date.parse(capturedAt)) ? [{ capturedAt, product }] : [];
});

export const savedReports = snapshots.map(({ capturedAt, product }) => ({
  code: product.code,
  name: product.name,
  capturedAt,
}));

export function findProductSnapshot(code: string) {
  return snapshots.find(({ product }) => product.code === code.trim());
}
