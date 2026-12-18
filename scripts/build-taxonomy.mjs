import { mkdir, readFile, writeFile } from "node:fs/promises";
import { parseTaxonomy } from "./parse-taxonomy.mjs";

const input = new URL("../data/off-taxonomies/", import.meta.url);
const output = new URL("../lib/taxonomy/", import.meta.url);
const taxonomies = ["materials", "shapes", "recycling"];

const tables = await Promise.all(taxonomies.map(async (name) => {
  const source = await readFile(new URL(`packaging_${name}.txt`, input), "utf8");
  return [name, parseTaxonomy(source)];
}));

await mkdir(output, { recursive: true });

for (const [name, entries] of tables) {
  const json = entries.map((entry) => `  ${JSON.stringify(entry)}`).join(",\n");
  await writeFile(new URL(`${name}.json`, output), `[\n${json}\n]\n`);
  console.log(`${name}: ${entries.length} entries`);
}
