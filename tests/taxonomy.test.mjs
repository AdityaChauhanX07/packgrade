import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseTaxonomy } from "../scripts/parse-taxonomy.mjs";
import materials from "../lib/taxonomy/materials.json";
import shapes from "../lib/taxonomy/shapes.json";
import recycling from "../lib/taxonomy/recycling.json";

describe("packaging taxonomies", () => {
  it.each([
    ["materials", materials, 301],
    ["shapes", shapes, 125],
    ["recycling", recycling, 29],
  ])("%s rebuilds from its upstream snapshot with valid parent links", (name, entries, count) => {
    const path = new URL(`../data/off-taxonomies/packaging_${name}.txt`, import.meta.url);
    expect(parseTaxonomy(readFileSync(path, "utf8"))).toEqual(entries);

    const byId = new Map(entries.map((entry) => [entry.id, entry]));
    expect(byId.size).toBe(count);
    for (const entry of entries) {
      for (const parent of entry.parents) {
        expect(byId.has(parent)).toBe(true);
      }
    }
  });

  it("resolves an international parent alias to its canonical material", () => {
    expect(materials.find(({ id }) => id === "en:pet-transparent")?.parents).toEqual([
      "en:pet-1-polyethylene-terephthalate",
    ]);
  });

  it("keeps the aliases and parent of a repeated recycling entry", () => {
    expect(recycling.find(({ id }) => id === "en:return-pet-bottle-to-store")).toMatchObject({
      parents: ["en:return-to-store"],
      aliases: ["en:pet-deposit-bottle"],
    });
  });

  it("reports a missing parent", () => {
    expect(() => parseTaxonomy("< en: Missing\nen: Tray\n")).toThrow("Unresolved parent en:missing");
  });
});
