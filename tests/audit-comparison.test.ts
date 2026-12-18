import { describe, expect, it } from "vitest";
import type { AuditRow } from "../lib/audit";
import { compareAudits } from "../lib/audit-comparison";
import { gradeFor } from "../lib/engine/grade";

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
    expect(comparison.annual).toEqual({ matched: 2, before: 1, after: 0.6 });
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
    expect(comparison.annual).toEqual({ matched: 0, before: 0, after: 0 });
    expect(comparison.products).toMatchObject([
      { code: "222222", change: "unavailable", tonnesChange: null },
      { code: "333333", change: "unchanged", tonnesChange: null },
      { code: "555555", change: "added", tonnesChange: null },
      { code: "444444", change: "unavailable", tonnesChange: null },
      { code: "111111", change: "removed", tonnesChange: null },
    ]);
  });
});
