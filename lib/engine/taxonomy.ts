import { tag } from "../taxonomy/tag.mjs";
import materials from "../taxonomy/materials.json";
import shapes from "../taxonomy/shapes.json";
import recycling from "../taxonomy/recycling.json";

type Entry = {
  id: string;
  name: string;
  parents: string[];
  aliases: string[];
};

export type TaxonomyField = string | { id?: string | null } | null;

function taxonomy(entries: Entry[]) {
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  const aliases = new Map(entries.flatMap(({ id, aliases }) => aliases.map((alias) => [alias, id])));

  function resolve(field: TaxonomyField | undefined) {
    const value = typeof field === "string" ? field : field?.id;
    if (typeof value !== "string") return null;
    const match = /^([a-z]{2}):\s*(.+)$/i.exec(value.trim());
    const language = match?.[1].toLowerCase() ?? "en";
    const name = match?.[2] ?? value;
    const key = tag(language, name);
    if (!key) return null;
    const international = tag("xx", name) ?? "";
    return byId.get(key)
      ?? byId.get(aliases.get(key) ?? "")
      ?? byId.get(international)
      ?? byId.get(aliases.get(international) ?? "")
      ?? null;
  }

  function inherit<T>(id: string | undefined, rules: ReadonlyMap<string, T>) {
    const queue = id ? [id] : [];
    const seen = new Set(queue);
    for (const current of queue) {
      const rule = rules.get(current);
      if (rule !== undefined) return rule;
      for (const parent of byId.get(current)?.parents ?? []) {
        if (seen.has(parent)) continue;
        seen.add(parent);
        queue.push(parent);
      }
    }
    return undefined;
  }

  return { resolve, inherit };
}

export const materialTaxonomy = taxonomy(materials);
export const shapeTaxonomy = taxonomy(shapes);
export const recyclingTaxonomy = taxonomy(recycling);

export function indexRules<T extends string>(groups: Record<T, readonly string[]>) {
  return new Map(Object.entries<readonly string[]>(groups).flatMap(([kind, ids]) =>
    ids.map((id) => [id.includes(":") ? id : `en:${id}`, kind as T] as const),
  ));
}
