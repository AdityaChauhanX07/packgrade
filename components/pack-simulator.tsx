"use client";

import { useState } from "react";
import { applySwaps, holdEstimatedWeights, type PartSwap } from "../lib/engine/fixes";
import { gradePack, type GradeReport, type Pack, type PackagingPart } from "../lib/engine/grade";
import { materialRules } from "../lib/engine/materials";
import { materialTaxonomy, shapeTaxonomy } from "../lib/engine/taxonomy";
import { positiveNumber } from "../lib/engine/weights";
import materials from "../lib/taxonomy/materials.json";
import shapes from "../lib/taxonomy/shapes.json";
import { GradeBadge, grams, percent } from "./grade-display";

const materialOptions = materials
  .filter(({ id }) => materialTaxonomy.inherit(id, materialRules) !== "gas")
  .sort((a, b) => a.name.localeCompare(b.name, "en"));
const shapeOptions = [...shapes].sort((a, b) => a.name.localeCompare(b.name, "en"));

type Props = { pack: Pack; original: GradeReport; dropIns: readonly PartSwap[] };

export function PackSimulator({ pack, original, dropIns }: Props) {
  const [design, setDesign] = useState(() => holdEstimatedWeights(pack, original.parts));
  const revised = gradePack(design);
  const byIndex = new Map(revised.parts.map((part) => [part.index, part]));

  function update(index: number, patch: Partial<PackagingPart>) {
    setDesign((current) => ({
      ...current,
      parts: current.parts.map((part, row) => row === index ? { ...part, ...patch } : part),
    }));
  }

  return (
    <section className="report-section simulator" aria-labelledby="simulator-heading">
      <h2 id="simulator-heading">Redesign simulator</h2>
      <p className="tool-intro">Edit the parts to see the grade change. Clear a weight to use an estimate.</p>

      <div className="simulator-comparison" role="status" aria-live="polite">
        <div>
          <strong>Original</strong>
          {original.grade && original.score !== null && <>
            <GradeBadge grade={original.grade} />
            <span>{percent(original.score)} recyclable</span>
          </>}
        </div>
        <div>
          <strong>Redesign</strong>
          {revised.grade && revised.score !== null ? <>
            <GradeBadge grade={revised.grade} />
            <span>{percent(revised.score)} recyclable</span>
            <span>{grams(Math.max(0, revised.totalGrams - revised.recyclableGrams))} non-recyclable per pack</span>
          </> : <span>No grade available</span>}
        </div>
      </div>

      <div className="tool-actions">
        {dropIns.length > 0 && (
          <button type="button" className="tool-button" onClick={() => setDesign((current) => applySwaps(current, dropIns))}>
            Apply suggested fixes
          </button>
        )}
        <button type="button" className="tool-button secondary" onClick={() => setDesign(holdEstimatedWeights(pack, original.parts))}>
          Reset
        </button>
      </div>

      {original.parts.map((baseline) => {
        const { index } = baseline;
        const part = design.parts[index];
        const weight = part.weight_specified ?? part.weight_measured ?? part.weight ?? part.estimatedUnitGrams;
        const count = positiveNumber(part.number_of_units ?? baseline.units);
        const invalidCount = !Number.isSafeInteger(count);
        const invalidWeight = weight !== undefined && weight !== "" && positiveNumber(weight) === undefined;
        const row = byIndex.get(index);

        return (
          <fieldset key={index} className="simulator-part">
            <legend>{baseline.shapeName}</legend>
            <label>
              Shape
              <select value={shapeTaxonomy.resolve(part.shape)?.id ?? ""} onChange={(e) => update(index, { shape: e.target.value })}>
                <option value="">Unspecified</option>
                {shapeOptions.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              </select>
            </label>
            <label>
              Material
              <select value={materialTaxonomy.resolve(part.material)?.id ?? ""} onChange={(e) => update(index, { material: e.target.value })}>
                <option value="">Unspecified</option>
                {materialOptions.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              </select>
            </label>
            <label>
              Count
              <input type="number" min="1" step="1" value={part.number_of_units ?? baseline.units}
                aria-invalid={invalidCount} onChange={(e) => update(index, { number_of_units: e.target.value })} />
              {invalidCount && <small>Enter a whole number above zero. Using 1 for now.</small>}
            </label>
            <label>
              Weight per part (g)
              <input type="number" min="0" step="any" value={weight ?? ""} placeholder={row ? String(row.unitGrams) : undefined}
                aria-invalid={invalidWeight} onChange={(e) => update(index, {
                  weight_specified: e.target.value || undefined,
                  weight_measured: undefined,
                  weight: undefined,
                  estimatedUnitGrams: undefined,
                })} />
              {row?.weightSource === "estimated" && <small>Using an estimate of {grams(row.unitGrams)}.</small>}
            </label>
          </fieldset>
        );
      })}
    </section>
  );
}
