import { rename, writeFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";

const barcodes = ["3017620422003", "3608580065340", "5449000000996"];
const agent = process.env.OFF_USER_AGENT?.trim() || "PackGrade/0.1 (https://packgrade-arbiter.vercel.app)";
const target = new URL("../data/product-snapshots.json", import.meta.url);
const staged = new URL(`../data/product-snapshots.${process.pid}.tmp`, import.meta.url);

const snapshots = [];
for (const code of barcodes) {
  const url = new URL(`https://world.openfoodfacts.org/api/v3/product/${code}`);
  url.searchParams.set("fields", "code,product_name,brands,quantity,packagings,packagings_complete");
  url.searchParams.set("tags_lc", "en");
  url.searchParams.set("product_type", "food");
  const response = await fetch(url, {
    headers: { "User-Agent": agent, Accept: "application/json" },
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) throw new Error(`Open Food Facts returned HTTP ${response.status} for ${code}`);

  const { product } = await response.json();
  if (product?.code !== code || typeof product.product_name !== "string" || !product.product_name.trim()
      || !Array.isArray(product.packagings) || !product.packagings.length) {
    throw new Error(`The response for ${code} has no usable packaging record`);
  }
  snapshots.push({ capturedAt: new Date().toISOString(), product });
  if (snapshots.length < barcodes.length) await delay(5_000);
}

// Keep the existing snapshots if any upstream read or validation fails.
await writeFile(staged, `${JSON.stringify(snapshots, null, 2)}\n`, { flag: "wx" });
await rename(staged, target);
console.log(`Saved ${snapshots.length} Open Food Facts product snapshots.`);
