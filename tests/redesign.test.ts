import { describe, expect, it } from "vitest";
import { holdEstimatedWeights, planFixes } from "../lib/engine/fixes";
import { gradePack } from "../lib/engine/grade";
import { createRedesignHash, readRedesignHash } from "../lib/redesign";
import { findSample } from "../lib/samples";

function sample(code: string) {
  const pack = findSample(code);
  if (!pack) throw new Error(`Unknown demo ${code}`);
  return pack;
}

describe("shareable redesigns", () => {
  it("recreates a changed material, shape, count and exact weight in a fresh pack", () => {
    const original = sample("demo-water");
    const design = {
      ...original,
      parts: original.parts.map((part, index) => index === 2 ? {
        shape: "en:film",
        material: "en:pp-5-polypropylene",
        number_of_units: "2",
        weight_specified: "4.2",
      } : part),
    };

    const link = createRedesignHash({ product: { code: original.code, name: "Café 比較" }, original, design });
    if (!("hash" in link)) throw new Error(link.error);
    const saved = readRedesignHash(link.hash);
    if (!saved) throw new Error("Failed to read shared design");

    expect(saved.product).toEqual({ code: "demo-water", name: "Café 比較" });
    expect(saved.original.parts[2]).toMatchObject({ shape: "en:sleeve", weight_measured: 3.5 });
    expect(saved.design.parts[2]).toMatchObject({
      shape: "en:film", material: "en:pp-5-polypropylene", number_of_units: 2, weight_specified: 4.2,
    });
    expect(gradePack(saved.original).score).toBe(gradePack(original).score);
    expect(gradePack(saved.design).score).toBe(gradePack(design).score);
  });

  it("retains held estimates, automatic weights and the pack confidence inputs", () => {
    const original = sample("demo-cookies");
    const plan = planFixes(original);
    const baseline = holdEstimatedWeights(original, plan.before.parts);
    const design = {
      ...baseline,
      parts: baseline.parts.map((part, index) => index === 0 ? {
        ...part, material: "en:pp-5-polypropylene", estimatedUnitGrams: undefined,
      } : part),
    };
    const link = createRedesignHash({ product: original, original, design });
    if (!("hash" in link)) throw new Error(link.error);
    const saved = readRedesignHash(link.hash);
    if (!saved) throw new Error("Failed to read shared design");

    expect(saved.original.parts[0].estimatedUnitGrams).toBe(15);
    expect(saved.design.parts[0].estimatedUnitGrams).toBeUndefined();
    expect(saved.design.quantity).toBe(original.quantity);
    expect(gradePack(saved.design).confidence).toEqual(gradePack(design).confidence);
    expect(gradePack(saved.design).score).toBe(gradePack(design).score);
    expect(gradePack(saved.design).parts[0].weightSource).toBe("estimated");
  });

  it("round-trips a sleeve’s measurements and test result in the redesign", () => {
    const original = sample("demo-water");
    const parts = [...original.parts];
    parts[2] = { ...parts[2], sleeve: { coverage: "0", recyClassCoverage: "52.5", bottleSize: "over-500-up-to-550", floatResult: "floats" } };
    const link = createRedesignHash({ product: original, original, design: { ...original, parts } });
    if (!("hash" in link)) throw new Error(link.error);
    const saved = readRedesignHash(link.hash);

    expect(saved?.design.parts[2].sleeve).toEqual({ coverage: 0, recyClassCoverage: 52.5, bottleSize: "over-500-up-to-550", floatResult: "floats" });
    expect(saved?.original.parts[2].sleeve).toBeUndefined();
    const data = JSON.parse(Buffer.from(link.hash.slice("#design=".length), "base64url").toString());
    const dataHash = () => "#design=" + Buffer.from(JSON.stringify(data)).toString("base64url");
    data.design[2][6].recyClassCoverage = 101;
    expect(readRedesignHash(dataHash())).toBeNull();
    data.design[2][6] = { coverage: 0, bottleSize: "up-to-550", floatResult: "floats" };
    expect(readRedesignHash(dataHash())?.design.parts[2].sleeve).toEqual({ coverage: 0, bottleSize: "up-to-550", floatResult: "floats" });
    data.design[2][6].floatResult = "invalid";
    expect(readRedesignHash(dataHash())).toBeNull();
  });

  it("rejects invalid input instead of copying a link that silently uses a fallback", () => {
    const original = sample("demo-water");
    for (const patch of [{ number_of_units: "" }, { number_of_units: 1.5 }, { weight_specified: "0" }]) {
      const parts = [{ ...original.parts[0], ...patch }, ...original.parts.slice(1)];
      const link = createRedesignHash({ product: original, original, design: { ...original, parts } });
      expect(link).toEqual({ error: "Enter valid counts and weights before sharing." });
    }
  });

  it.each(["", "#other=value", "#design=!", "#design=ba", "#design=" + "a".repeat(8001)])(
    "rejects missing, malformed and oversized fragments",
    (hash) => expect(readRedesignHash(hash)).toBeNull(),
  );

  it("rejects unsupported data and rows that cannot be graded safely", () => {
    const payload = {
      v: 1, code: "demo-water", name: "Water", complete: true, quantity: "500 ml",
      original: [["en:bottle", "en:pet-transparent", 1, 21, "measured", null]],
      design: [["en:bottle", "en:pet-transparent", 1, 21, "measured", null]],
    };
    const hash = (value: object) => "#design=" + Buffer.from(JSON.stringify(value)).toString("base64url");
    expect(readRedesignHash(hash(payload))).not.toBeNull();
    expect(readRedesignHash(hash({ ...payload, v: 2 }))).toBeNull();
    expect(readRedesignHash(hash({ ...payload, code: "//example.com" }))).toBeNull();
    expect(readRedesignHash(hash({ ...payload, design: [...payload.design, ...payload.design] }))).toBeNull();
    expect(readRedesignHash(hash({ ...payload, design: [[null, "en:gas", 1, 10, "provided", null]] }))).toBeNull();
    expect(readRedesignHash(hash({ ...payload, design: [[null, null, 1, -2, "estimated", null]] }))).toBeNull();
  });
});
