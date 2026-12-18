import { describe, expect, it } from "vitest";
import { applySwaps, holdEstimatedWeights, planFixes } from "../lib/engine/fixes";
import { gradePack } from "../lib/engine/grade";
import { findSample, samples } from "../lib/samples";

function demo(code: string) {
  const sample = findSample(`demo-${code}`);
  if (!sample) throw new Error(`Unknown sample ${code}`);
  return sample;
}

describe("demo grades", () => {
  it.each([
    ["cola", "A", 99.5],
    ["water", "C", 78.0],
    ["chips", "E", 0],
    ["spread", "A", 99.2],
    ["yogurt", "E", 46.7],
    ["juice", "E", 45.8],
    ["cookies", "D", 67.4],
  ])("grades %s %s at about %s%%", (code, grade, score) => {
    const pack = gradePack(demo(code));
    expect(pack.grade).toBe(grade);
    expect(pack.score).toBeCloseTo(score, 1);
  });

  it("has four packs below 70% and labels incomplete weights separately", () => {
    expect(samples.filter((sample) => (gradePack(sample).score ?? 0) < 70)).toHaveLength(4);
    expect(gradePack(demo("cookies")).confidence.level).toBe("medium");
  });
});

describe("fixes", () => {
  it("moves the sparkling water from C to B with a PP sleeve", () => {
    const { before, dropIns, after } = planFixes(demo("water"));
    expect(before.grade).toBe("C");
    expect(dropIns[0].label).toBe("PP sleeve");
    expect(after?.grade).toBe("B");
    expect(after?.score).toBeCloseTo(89.4, 1);
  });

  it("keeps the chips redesign separate from the drop-in result", () => {
    const { options, after } = planFixes(demo("chips"));
    expect(options[0]).toMatchObject({ label: "Mono-material PP film", kind: "drop-in" });
    expect(after).toMatchObject({ grade: "E", score: 30 });
    expect(options.find(({ kind }) => kind === "redesign")).toMatchObject({ grade: "A", score: 100 });
  });

  it("regrades the yogurt with both replacements", () => {
    const { dropIns, after } = planFixes(demo("yogurt"));
    expect(dropIns.map(({ label }) => label)).toEqual(["PP pot", "HDPE closure"]);
    expect(after?.grade).toBe("B");
    expect(after?.score).toBeCloseTo(88.6, 1);
  });

  it.each(["cola", "spread", "juice"])("finds no meaningful drop-in for %s", (code) => {
    const { dropIns, after } = planFixes(demo(code));
    expect(dropIns).toEqual([]);
    expect(after).toBeNull();
  });

  it("holds estimated weights constant and flags unspecified materials", () => {
    const { before, dropIns, after, advice } = planFixes(demo("cookies"));
    expect(before.totalGrams).toBe(46);
    expect(dropIns.map(({ label }) => label)).toEqual(["PP tray"]);
    expect(after?.score).toBeCloseTo(100 * 37 / 46, 6);
    expect(advice.map(({ partIndex }) => partIndex)).toEqual([0, 1]);
  });

  it("re-evaluates the sleeve penalty when a bottle changes to PET", () => {
    const plan = planFixes({ parts: [
      { shape: "bottle", material: "PVC", weight: 10 },
      { shape: "sleeve", material: "PETG", weight: 10 },
    ] });
    const clearPet = plan.options.find(({ material }) => material === "en:pet-transparent");
    expect(clearPet?.score).toBe(50);
    expect(plan.after?.score).toBe(90);
  });
});

it("keeps weights and estimate provenance when applying a simulated swap", () => {
  const pack = demo("cookies");
  const plan = planFixes(pack);
  const held = holdEstimatedWeights(pack, plan.before.parts);
  const revised = gradePack(applySwaps(held, plan.dropIns));
  expect(revised.score).toBe(plan.after?.score);
  expect(revised.parts[0].weightSource).toBe("estimated");
  expect(revised.confidence.weightCoverage).toBe(plan.before.confidence.weightCoverage);
  expect(pack.parts[0].material).toBe("en:plastic");
});
