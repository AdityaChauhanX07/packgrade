export const sleeveProtocols = {
  "SORT-S-01": { label: "SORT-S-01 near-infrared sorting", url: "https://plasticsrecycling.org/wp-content/uploads/2024/07/SORT-S-01-NIR.pdf" },
  "SORT-S-04": { label: "SORT-S-04 colour sorting for clear PET", url: "https://plasticsrecycling.org/wp-content/uploads/2024/07/SORT-S-04-Color.pdf" },
  "PET-S-05": { label: "PET-S-05 sink or float test", url: "https://plasticsrecycling.org/wp-content/uploads/2024/07/PET-S-05.pdf" },
  "PET-CG-02": { label: "PET-CG-02 compatibility for clear PET", url: "https://plasticsrecycling.org/wp-content/uploads/2025/09/PET-CG-02_rev8.pdf" },
  "SEP-01": { label: "Sorting Evaluation Protocol (PDF)", url: "https://recyclass.eu/wp-content/uploads/2026/03/SEP-01-V3.0.pdf" },
} as const;

export const sleeveTestStatuses = {
  planned: "Planned",
  "in-progress": "In progress",
  completed: "Completed",
} as const;

export type SleeveProtocol = keyof typeof sleeveProtocols;
type TestStatus = keyof typeof sleeveTestStatuses;
export type SleeveTest = { status?: TestStatus; evidence?: string };
export type SleeveTests = Partial<Record<SleeveProtocol, SleeveTest>>;

export function isSleeveTestStatus(value: unknown): value is TestStatus {
  return typeof value === "string" && Object.hasOwn(sleeveTestStatuses, value);
}

export function evidenceUrl(value?: string) {
  const text = value?.trim();
  if (!text || !/^https?:\/\/[^/\\]/i.test(text) || /\s/.test(text)) return undefined;
  try {
    const url = new URL(text);
    return url.username || url.password ? undefined : url.href;
  } catch {
    return undefined;
  }
}

export function readSleeveTests(value: unknown): SleeveTests | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const tests: SleeveTests = {};
  for (const [id, record] of Object.entries(value)) {
    if (!Object.hasOwn(sleeveProtocols, id) || !record || typeof record !== "object" || Array.isArray(record)) return null;
    const { status, evidence } = record as Record<string, unknown>;
    if (status !== undefined && !isSleeveTestStatus(status)) return null;
    if (evidence !== undefined && typeof evidence !== "string") return null;
    const link = evidenceUrl(evidence);
    if (evidence?.trim() && !link) return null;
    if (status || link) tests[id as SleeveProtocol] = { ...(status && { status }), ...(link && { evidence: link }) };
  }
  return tests;
}
