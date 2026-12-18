import { gradePack } from "./engine/grade";
import { readRedesignHash } from "./redesign";
import type { SavedAudit } from "./saved-audits";
import { petSleeveIndexes } from "./sleeve-guidance";

export type AuditRedesign = {
  hash: string;
  recorded: number;
  planned: number;
  inProgress: number;
  completed: number;
};

export function auditRedesignPrefix(auditId: string) {
  return `packgrade:audit-redesign:v1:${encodeURIComponent(auditId)}:`;
}

function redesignProgress(hash: string, code: string): { redesign: AuditRedesign; error?: never } | { error: string; redesign?: never } {
  const saved = readRedesignHash(hash);
  if (!saved) return { error: "Paste a valid PackGrade redesign link." };
  if (saved.product.code !== code) return { error: `This redesign is for ${saved.product.code}. Select a link for ${code}.` };

  const redesign = { hash, recorded: 0, planned: 0, inProgress: 0, completed: 0 };
  for (const index of petSleeveIndexes(gradePack(saved.design))) {
    for (const { status } of Object.values(saved.design.parts[index].sleeve?.tests ?? {})) {
      redesign.recorded++;
      if (status === "planned") redesign.planned++;
      if (status === "in-progress") redesign.inProgress++;
      if (status === "completed") redesign.completed++;
    }
  }
  return { redesign };
}

export function readAuditRedesigns(storage: Storage, audit: SavedAudit) {
  const links = new Map<string, AuditRedesign>();
  if (storage.getItem(audit.id) === null) return links;
  const prefix = auditRedesignPrefix(audit.id);
  for (const { code } of audit.rows) {
    const hash = storage.getItem(prefix + code);
    if (!hash) continue;
    const { redesign } = redesignProgress(hash, code);
    if (redesign) links.set(code, redesign);
  }
  return links;
}

export function storeAuditRedesign(storage: Storage, audit: SavedAudit, code: string, link: string): ReturnType<typeof redesignProgress> {
  if (!audit.rows.some((row) => row.code === code)) return { error: "Choose a product in this saved audit." };
  let url: URL;
  try {
    url = new URL(link, "https://packgrade.invalid");
  } catch {
    return { error: "Paste a valid PackGrade redesign link." };
  }
  if (!["http:", "https:"].includes(url.protocol) || !["/redesign", "/redesign/"].includes(url.pathname)) {
    return { error: "Paste a valid PackGrade redesign link." };
  }

  const parsed = redesignProgress(url.hash, code);
  if (!parsed.redesign) return parsed;
  if (storage.getItem(audit.id) === null) return { error: "This saved audit is no longer available." };
  const key = auditRedesignPrefix(audit.id) + code;
  // Keep only the validated fragment so opening a redesign stays on the current site.
  storage.setItem(key, parsed.redesign.hash);
  if (storage.getItem(audit.id) === null) {
    storage.removeItem(key);
    return { error: "This saved audit is no longer available." };
  }
  return parsed;
}

export function removeAuditRedesign(storage: Storage, auditId: string, code: string) {
  storage.removeItem(auditRedesignPrefix(auditId) + code);
}
