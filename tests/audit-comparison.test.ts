import { describe, expect, it } from "vitest";
import type { AuditRow } from "../lib/audit";
import { auditComparisonCsv, compareAudits } from "../lib/audit-comparison";
import { gradeFor } from "../lib/engine/grade";
import type { SavedAudit } from "../lib/saved-audits";

function grade(code: string, score: number, beforeGrams: number): AuditRow {
  return {
    code, name: code, grade: gradeFor(score), status: "graded", score, beforeGrams, afterGrams: 0,
    confidence: "high", changes: [],
  };
}

describe("saved audit comparison", () => {
  it("matches reordered barcodes and compares recorded packs at each audit’s volume", () => {
    const first = {
      entries: [{ code: "0123456", unitsPerYear: 100_000 }, { code: "123456", unitsPerYear: 0 }],
      rows: [grade("0123456", 45, 10), grade("123456", 96, 2)],
    };
    const second = {
      entries: [{ code: "123456", unitsPerYear: 0 }, { code: "0123456", unitsPerYear: 200_000 }],
      rows: [grade("123456", 74, 5), grade("0123456", 86, 3)],
    };

    const comparison = compareAudits(first, second);
    expect(comparison.grades).toEqual({ improved: 1, declined: 1, unchanged: 0 });
    expect(comparison.annual).toMatchObject({ matched: 2, before: 1, after: 0.6, volumeChange: 1 });
    expect(comparison.annual.packagingChange).toBeCloseTo(-1.4);
    expect(comparison.annual.volumeChange + comparison.annual.packagingChange).toBeCloseTo(-0.4);
    expect(comparison.products).toMatchObject([
      { code: "123456", change: "declined", tonnesChange: 0 },
      { code: "0123456", change: "improved", tonnesChange: -0.4 },
    ]);
    expect(compareAudits(second, first).products).toContainEqual(expect.objectContaining({
      code: "0123456", change: "declined", tonnesChange: 0.4,
    }));
  });

  it("excludes added, removed, unchecked, ungraded and missing volumes from annual changes", () => {
    const first = {
      entries: [
        { code: "111111", unitsPerYear: 30_000 }, { code: "222222", unitsPerYear: 90_000 },
        { code: "333333", unitsPerYear: null }, { code: "444444", unitsPerYear: 10_000 },
      ],
      rows: [grade("111111", 97, 2), grade("222222", 90, 6), grade("333333", 67, 20), grade("444444", 60, 20)],
    };
    const second = {
      entries: [
        { code: "222222", unitsPerYear: 95_000 }, { code: "333333", unitsPerYear: 40_000 },
        { code: "555555", unitsPerYear: 10_000 }, { code: "444444", unitsPerYear: 10_000 },
      ],
      rows: [
        { code: "222222", status: "unavailable", message: "Try again later." } satisfies AuditRow,
        grade("333333", 64, 20), grade("555555", 55, 50),
      ],
    };

    const comparison = compareAudits(first, second);
    expect(comparison.grades).toEqual({ improved: 0, declined: 0, unchanged: 1 });
    expect(comparison.annual).toEqual({ matched: 0, before: 0, after: 0, volumeChange: 0, packagingChange: 0 });
    expect(comparison.products).toMatchObject([
      { code: "222222", change: "unavailable", tonnesChange: null },
      { code: "333333", change: "unchanged", tonnesChange: null },
      { code: "555555", change: "added", tonnesChange: null },
      { code: "444444", change: "unavailable", tonnesChange: null },
      { code: "111111", change: "removed", tonnesChange: null },
    ]);
  });

  it("exports metadata, escaped text, and annual values only for matched barcodes", () => {
    const first: SavedAudit = {
      id: "baseline", name: "@Baseline", savedAt: "2026-12-17T08:00:00.000Z",
      entries: [{ code: "0123456", unitsPerYear: 0 }, { code: "222222", unitsPerYear: 50_000 }],
      rows: [grade("0123456", 44, 20), grade("222222", 86, 8)],
    };
    const second: SavedAudit = {
      id: "follow-up", name: "Follow-up", savedAt: "2026-12-18T08:00:00.000Z",
      entries: [{ code: "0123456", unitsPerYear: 100_000 }],
      rows: [{ ...grade("0123456", 83, 10), name: '=1+"Pack, Inc."', capturedAt: "2026-12-18T07:00:00.000Z" }],
    };

    const [header, matched, removed, end] = auditComparisonCsv(first, second).split("\r\n");
    expect(header).toContain('"baseline_matched_non_recyclable_tonnes_per_year","baseline_snapshot_captured_at"');
    expect(header).toMatch(/"non_recyclable_tonnes_per_year_change"$/);
    expect(matched).toBe([
      '"0123456","\'=1+""Pack, Inc.""","improved"',
      '"\'@Baseline","2026-12-17T08:00:00.000Z","graded","E",44,0,20,0,',
      '"Follow-up","2026-12-18T08:00:00.000Z","graded","B",83,100000,10,1,"2026-12-18T07:00:00.000Z"',
      "1",
    ].join(","));
    expect(removed).toBe([
      '"222222","222222","removed"',
      '"\'@Baseline","2026-12-17T08:00:00.000Z","graded","B",86,50000,8,,',
      '"Follow-up","2026-12-18T08:00:00.000Z","outside-catalogue",,,,,,',
      "",
    ].join(","));
    expect(end).toBe("");
    expect(auditComparisonCsv(second, first).split("\r\n")[1]).toMatch(/,-1$/);
  });
});
