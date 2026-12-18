function tag(language, name) {
  const slug = name.toLowerCase()
    .normalize("NFKD")
    .replace(/\p{Mark}/gu, "")
    .replace(/[^\p{Letter}\p{Number}]+/gu, "-")
    .replace(/^-|-$/g, "");

  return slug ? `${language}:${slug}` : null;
}

export function parseTaxonomy(source) {
  const entries = new Map();
  const names = new Map();

  for (const block of source.split(/\r?\n[\t ]*\r?\n/)) {
    let entry;
    const parentNames = [];

    for (const line of block.split(/\r?\n/)) {
      const match = line.match(/^(<\s*)?([a-z]{2}):\s*(.+)$/);
      if (!match) continue;

      const [, parent, language, text] = match;
      if (parent) {
        parentNames.push(tag(language, text));
        continue;
      }

      const labels = text.split(",").map((label) => label.trim());
      if (!entry) {
        const id = tag(language, labels[0]);
        if (!id) throw new Error(`Invalid tag: ${line}`);
        // Some upstream entries repeat the canonical tag to add translations.
        entry = entries.get(id)?.entry ?? { id, name: labels[0], parents: [], aliases: [] };
      }

      for (const label of labels) {
        const alias = tag(language, label);
        if (!alias) continue;
        if (!names.has(alias)) names.set(alias, new Set());
        names.get(alias).add(entry.id);
      }
    }

    if (entry) {
      const existing = entries.get(entry.id);
      if (existing) existing.parentNames.push(...parentNames);
      else entries.set(entry.id, { entry, parentNames });
    }
  }

  function canonicalId(alias) {
    if (entries.has(alias)) return alias;
    const matches = names.get(alias);
    return matches?.size === 1 ? matches.values().next().value : null;
  }

  for (const [alias] of names) {
    if (entries.has(alias) || !/^(en|xx):/.test(alias)) continue;
    const id = canonicalId(alias);
    if (id) entries.get(id).entry.aliases.push(alias);
  }

  return Array.from(entries.values(), ({ entry, parentNames }) => {
    entry.parents = Array.from(new Set(parentNames.map((alias) => {
      const id = canonicalId(alias);
      if (!id) throw new Error(`Unresolved parent ${alias} on ${entry.id}`);
      return id;
    })));
    return entry;
  });
}
