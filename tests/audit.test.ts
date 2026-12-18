import { describe, expect, it } from "vitest";
import { POST } from "../app/api/audit/route";
import { auditCsv, auditLimit, parseCatalogue, summariseAudit, type AuditRow } from "../lib/audit";
import { auditScenarios, compareAuditScenarios, projectAudit, scenarioChecklistCsv } from "../lib/audit-scenario";
import { holdEstimatedWeights, planFixes } from "../lib/engine/fixes";
import type { SavedAudit, SavedScenario } from "../lib/saved-audits";
import { samples } from "../lib/samples";

function request(codes: unknown) {
  return new Request("http://localhost/api/audit", { method: "POST", body: JSON.stringify({ codes }) });
}

describe("catalogue input", () => {
  it("retains leading zeroes and distinguishes blank and zero yearly volumes", () => {
    expect(parseCatalogue("barcode,units_per_year\r\n 0123456,9000\r\nDEMO-WATER\t0\r\n345678")).toEqual({
      entries: [
        { code: "0123456", unitsPerYear: 9000 },
        { code: "demo-water", unitsPerYear: 0 },
        { code: "345678", unitsPerYear: null },
      ],
    });
  });

  it("reads quoted CSV with a BOM, a barcode-only header, and blank TSV lines", () => {
    expect(parseCatalogue('\uFEFF"barcode","units_per_year"\r\n"0123456","0"\r\n"demo-water",""').entries).toEqual([
      { code: "0123456", unitsPerYear: 0 }, { code: "demo-water", unitsPerYear: null },
    ]);
    expect(parseCatalogue(" \t \nbarcode\ndemo-cola\n").entries).toEqual([{ code: "demo-cola", unitsPerYear: null }]);
  });

  it("points to a malformed quoting line after a multiline field", () => {
    const csv = 'barcode,units_per_year,product\r\n0123456,20,"Example\r\nBrand"\r\ndemo-cola,"25"extra';
    expect(parseCatalogue(csv).error).toBe("Line 4 has an invalid quoted field.");
  });

  it.each(["123456,1.5", "123456,-1", "123456,1,000", "123456,9007199254740992"])("rejects %s", (line) => {
    expect(parseCatalogue(line).error).toBeDefined();
  });

  it("accepts 50 products and rejects duplicate or oversized audits", () => {
    expect(parseCatalogue("demo-cola\nDEMO-COLA").error).toContain("more than once");
    const codes = Array.from({ length: 50 }, (_, i) => String(100000 + i));
    expect(auditLimit).toBe(50);
    expect(parseCatalogue(codes.join("\n")).entries).toHaveLength(50);
    expect(parseCatalogue([...codes, "900000"].join("\n")).error).toContain("50");
  });
});

describe("catalogue results", () => {
  it("streams all demo grades and estimates annual mass from supplied volumes", async () => {
    const response = await POST(request(samples.map(({ code }) => code)));
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toMatch(/ndjson/);
    const rows: AuditRow[] = (await response.text()).trim().split("\n").map((line) => JSON.parse(line));
    expect(rows.map(({ code }) => code)).toEqual(samples.map(({ code }) => code));

    const volumes = new Map([["demo-water", 100_000], ["demo-cola", 0]]);
    const summary = summariseAudit(rows, volumes);
    expect(summary).toMatchObject({ grades: { A: 2, B: 0, C: 1, D: 1, E: 3 }, graded: 7, belowC: 4, withVolumes: 2 });
    expect(summary.beforeTonnes).toBeCloseTo(0.54);
    expect(summary.afterTonnes).toBeCloseTo(0.26);

    const scenarios = auditScenarios(rows, new Map([
      ["demo-water", 100_000], ["demo-yogurt", 100_000], ["demo-cola", 100_000], ["demo-chips", 0],
    ]));
    expect(scenarios.slice(0, 2).map(({ row }) => row.code)).toEqual(["demo-yogurt", "demo-water"]);
    const [yogurt, water] = scenarios;
    expect(yogurt.options.map(({ label }) => label)).toEqual(["PP pot", "HDPE closure"]);
    expect(yogurt.row.confidence).toBe("high");
    expect(yogurt.potential).toBeCloseTo(1.324);
    expect(water.potential).toBeCloseTo(0.28);
    const [projected] = projectAudit(scenarios, new Set(yogurt.options.map(({ key }) => key)));
    expect(projected.wasteGrams).toBeCloseTo(yogurt.row.afterGrams);
    expect(projected.avoidedTonnes).toBeCloseTo(1.324);
  });

  it.each([{ codes: [] }, { codes: ["demo-water", "DEMO-WATER"] }, { codes: ["bad-code"] }, { codes: [123456] }])(
    "rejects invalid API batch $codes", async ({ codes }) => {
      expect((await POST(request(codes))).status).toBe(400);
    },
  );

  it("keeps the existing limit on individual API batches", async () => {
    const response = await POST(request(Array.from({ length: 21 }, (_, i) => String(100000 + i))));
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ message: expect.stringContaining("1 and 20") });
  });

  it("exports escaped product names and retains a zero volume", () => {
    const rows: AuditRow[] = [{ code: "0123456", name: '=1+"Test, Inc."\nBrand', status: "graded", grade: "D",
      score: 60, beforeGrams: 10, afterGrams: 5, confidence: "low", changes: ["PP lid"] }];
    const volumes = new Map([["0123456", 0]]);
    const csv = auditCsv(rows, volumes);
    const expected = '"0123456","\'=1+""Test, Inc.""\nBrand","graded",0,"D",60,10,5,0,0,';
    expect(csv).toContain(expected);
    expect(csv).toContain('"low",0,"PP lid"');
    expect(parseCatalogue(csv).entries).toEqual([{ code: "0123456", unitsPerYear: 0 }]);
  });
});

describe("audit what-if projections", () => {
  it("regrades chosen parts together when a bottle swap affects the sleeve", () => {
    const pack = { parts: [
      { shape: "en:bottle", material: "en:ps-6-polystyrene", weight_measured: 20 },
      { shape: "en:sleeve", material: "en:petg-polyethylene-terephthalate-glycol", weight_measured: 4 },
    ] };
    const { before, options, dropIns } = planFixes(pack);
    const bottleSwap = options.find(({ material }) => material === "en:pet-transparent");
    const sleeveSwap = dropIns.find(({ partIndex }) => partIndex === 1);
    if (!bottleSwap || !sleeveSwap || before.grade === null || before.score === null) throw new Error("Missing test fixes");
    const swaps = [bottleSwap, sleeveSwap];
    const row: AuditRow = {
      code: "0123456", name: "Bottle", status: "graded", grade: before.grade, score: before.score, confidence: "high",
      beforeGrams: before.totalGrams - before.recyclableGrams, afterGrams: 0.8,
      changes: swaps.map(({ label }) => label), fixPlan: { pack: holdEstimatedWeights(pack, before.parts), swaps },
    };
    const scenarios = auditScenarios([row], new Map([[row.code, 100_000]]));
    const [bottle] = projectAudit(scenarios, new Set([`${row.code}:0`]));
    const [sleeve] = projectAudit(scenarios, new Set([`${row.code}:1`]));
    const [both] = projectAudit(scenarios, new Set([`${row.code}:0`, `${row.code}:1`]));
    expect(bottle.wasteGrams).toBeCloseTo(4);
    expect(both.wasteGrams).toBeCloseTo(row.afterGrams);
    expect(both.avoidedTonnes).toBeCloseTo(2.08);
    expect(bottle.avoidedTonnes).toBeCloseTo(1.76);
    expect(sleeve.avoidedTonnes).toBeCloseTo(0.28);
  });

  it("offers older saved changes as one group and keeps missing and zero volumes distinct", () => {
    const row: AuditRow = {
      code: "demo-yogurt", name: "Yogurt", status: "graded", grade: "E", score: 40,
      beforeGrams: 15, afterGrams: 3, confidence: "high", changes: ["PP pot", "HDPE closure"],
    };
    const selected = new Set(["demo-yogurt:all"]);
    const scenarios = auditScenarios([row], new Map());
    expect(scenarios[0].options).toEqual([{ key: "demo-yogurt:all", label: "Apply saved fixes", partIndex: null }]);
    expect(projectAudit(scenarios, selected)).toEqual([{ code: row.code, grade: null, wasteGrams: 3, avoidedTonnes: null }]);
    expect(projectAudit(auditScenarios([row], new Map([[row.code, 0]])), selected)[0].avoidedTonnes).toBe(0);
    expect(compareAuditScenarios(scenarios, [...selected], []).differences).toEqual([
      { code: row.code, name: row.name, firstOnly: ["PP pot, HDPE closure"], secondOnly: [] },
    ]);
  });

  it("compares distinct fixes on one sales baseline and flags unavailable choices", async () => {
    const response = await POST(request(["demo-yogurt", "demo-water", "demo-chips"]));
    const rows: AuditRow[] = (await response.text()).trim().split("\n").map((line) => JSON.parse(line));
    const scenarios = auditScenarios(rows, new Map([["demo-yogurt", 100_000], ["demo-water", 100_000]]));
    const first = ["demo-yogurt:0", "demo-water:2"];
    const second = ["demo-yogurt:0", "demo-yogurt:1", "demo-chips:0", "demo-yogurt:99"];
    const comparison = compareAuditScenarios(scenarios, first, second);

    expect(comparison.first).toMatchObject({ unavailable: 0, missingVolumes: 0 });
    expect(comparison.first.avoidedTonnes).toBeCloseTo(1.54);
    expect(comparison.second).toMatchObject({ unavailable: 1, missingVolumes: 1 });
    expect(comparison.second.avoidedTonnes).toBeCloseTo(1.324);
    expect(comparison.differences).toEqual([
      { code: "demo-yogurt", name: "Yogurt", firstOnly: [], secondOnly: ["HDPE closure"] },
      { code: "demo-water", name: "Sparkling water", firstOnly: ["PP sleeve"], secondOnly: [] },
      { code: "demo-chips", name: "Potato chips", firstOnly: [], secondOnly: ["Mono-material PP film"] },
    ]);
    expect(compareAuditScenarios(scenarios, first, [...first, first[0]]).differences).toEqual([]);
  });

  it("exports only saved fixes with each product’s projection, keeping zero and missing sales distinct", async () => {
    const response = await POST(request(["demo-yogurt", "demo-water", "demo-chips"]));
    const rows: AuditRow[] = (await response.text()).trim().split("\n").map((line) => JSON.parse(line));
    const capturedAt = "2026-12-18T06:00:00.000Z";
    rows[0] = { ...rows[0], code: "0123456", capturedAt };
    rows.push({ code: "222222", name: "Legacy tray", status: "graded", grade: "D", score: 55,
      beforeGrams: 10, afterGrams: 6, confidence: "low", changes: ["PP tray", "PP label"] });
    const audit: SavedAudit = {
      id: "audit", name: "Catalogue", savedAt: "2026-12-18T07:00:00.000Z", rows, entries: [
        { code: "0123456", unitsPerYear: 100_000 }, { code: "demo-water", unitsPerYear: 0 },
        { code: "demo-chips", unitsPerYear: 250 }, { code: "222222", unitsPerYear: null },
      ],
    };
    const scenario: SavedScenario = { id: "scenario", name: "=Launch", savedAt: "2026-12-18T08:00:00.000Z",
      fixes: ["0123456:0", "demo-water:2", "222222:all", "demo-yogurt:99"] };
    const products = auditScenarios(rows, new Map(audit.entries.map(({ code, unitsPerYear }) => [code, unitsPerYear])));
    const { csv, unavailable } = scenarioChecklistCsv(audit, scenario, products);
    expect(unavailable).toBe(1);
    if (!csv) throw new Error("Missing scenario checklist");

    const [header, ...lines] = csv.trimEnd().split("\r\n");
    const columns = header.replaceAll('"', "").split(",");
    const records = lines.map((line) => Object.fromEntries(line.replaceAll('"', "").split(",").map((cell, index) => [columns[index], cell])));
    expect(records).toMatchObject([
      { barcode: "0123456", selected_fixes: "PP pot", units_per_year: "100000", snapshot_captured_at: capturedAt,
        audit: "Catalogue", scenario: "'=Launch", scenario_saved_at: scenario.savedAt, implementation_status: "" },
      { barcode: "demo-water", selected_fixes: "PP sleeve", units_per_year: "0", estimated_tonnes_avoided_per_year: "0" },
      { barcode: "222222", selected_fixes: "PP tray | PP label", units_per_year: "", projected_grade: "", estimated_tonnes_avoided_per_year: "" },
    ]);
    expect(Number(records[0].estimated_tonnes_avoided_per_year)).toBeCloseTo(1.26);
    expect(scenarioChecklistCsv(audit, { ...scenario, fixes: ["demo-yogurt:99"] }, products)).toEqual({ csv: null, unavailable: 1 });

    const tracked = scenarioChecklistCsv(audit, scenario, products, new Map([
      ["0123456", "implemented"], ["222222", "in_progress"], ["demo-chips", "planned"],
    ]));
    expect(tracked.csv?.trimEnd().split("\r\n").slice(1).map((line) => line.split(",").at(-1))).toEqual([
      '"Implemented"', "", '"In progress"',
    ]);
  });
});
