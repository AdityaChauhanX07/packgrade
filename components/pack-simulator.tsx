"use client";

import { useState } from "react";
import { downloadText } from "../lib/download";
import { applySwaps, holdEstimatedWeights, type PartSwap } from "../lib/engine/fixes";
import { gradePack, type GradeReport, type Pack, type PackagingPart } from "../lib/engine/grade";
import { materialRules } from "../lib/engine/materials";
import { materialTaxonomy, shapeTaxonomy } from "../lib/engine/taxonomy";
import { positiveNumber } from "../lib/engine/weights";
import { redesignReviewHtml } from "../lib/redesign-review";
import { createRedesignHash, redesignInputError, weightInput, type RedesignProduct } from "../lib/redesign";
import { petSleeveIndexes } from "../lib/sleeve-guidance";
import materials from "../lib/taxonomy/materials.json";
import shapes from "../lib/taxonomy/shapes.json";
import { GradeBadge, grams, percent } from "./grade-display";
import { SleeveCheck } from "./sleeve-check";

const materialOptions = materials
  .filter(({ id }) => materialTaxonomy.inherit(id, materialRules) !== "gas")
  .sort((a, b) => a.name.localeCompare(b.name, "en"));
const shapeOptions = [...shapes].sort((a, b) => a.name.localeCompare(b.name, "en"));

type Props = {
  product: RedesignProduct;
  pack: Pack;
  original: GradeReport;
  dropIns: readonly PartSwap[];
  initialDesign?: Pack;
};

type Notice = { message: string; link?: string };

function clearOutdatedSleeveDetails(previous: PackagingPart, part: PackagingPart) {
  if (!part.sleeve || previous === part) return part;
  if (previous.shape !== part.shape) return { ...part, sleeve: undefined };
  if (materialTaxonomy.resolve(previous.material)?.id !== materialTaxonomy.resolve(part.material)?.id) {
    return { ...part, sleeve: { ...part.sleeve, floatResult: undefined, tests: undefined } };
  }
  return part;
}

export function PackSimulator({ product, pack, original, dropIns, initialDesign }: Props) {
  const startDesign = () => initialDesign ?? holdEstimatedWeights(pack, original.parts);
  const [design, setDesign] = useState(startDesign);
  const [notice, setNotice] = useState<Notice | null>(null);
  const revised = gradePack(design);
  const byIndex = new Map(revised.parts.map((part) => [part.index, part]));
  const sleeveIndexes = petSleeveIndexes(revised);

  function update(index: number, patch: Partial<PackagingPart>) {
    setNotice(null);
    setDesign((current) => ({
      ...current,
      parts: current.parts.map((part, row) => row === index ? clearOutdatedSleeveDetails(part, { ...part, ...patch }) : part),
    }));
  }

  function applySuggestedFixes() {
    setNotice(null);
    setDesign((current) => {
      const swapped = applySwaps(current, dropIns);
      const parts = swapped.parts.map((part, index) => clearOutdatedSleeveDetails(current.parts[index], part));
      return { ...swapped, parts };
    });
  }

  async function share() {
    const linkData = createRedesignHash({ product, original: pack, design });
    if ("error" in linkData) {
      setNotice({ message: linkData.error });
      return;
    }

    const url = new URL("/redesign", window.location.origin);
    url.hash = linkData.hash;
    try {
      await navigator.clipboard.writeText(url.href);
      setNotice({ message: "Redesign link copied." });
    } catch {
      setNotice({ message: "Select and copy this redesign link.", link: url.href });
    }
  }

  function downloadReview() {
    const error = redesignInputError(design, revised, "downloading the review");
    if (error) {
      setNotice({ message: error });
      return;
    }
    if (!Number.isFinite(original.score) || !Number.isFinite(revised.score)) {
      setNotice({ message: "The review needs estimates for the original and redesigned packs." });
      return;
    }
    downloadText(`packgrade-${product.code}-redesign-review.html`, redesignReviewHtml({ product, design, original, revised }), "text/html;charset=utf-8");
    setNotice(null);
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
          <button type="button" className="tool-button" onClick={applySuggestedFixes}>
            Apply suggested fixes
          </button>
        )}
        <button type="button" className="tool-button secondary" onClick={() => {
          setNotice(null);
          setDesign(startDesign());
        }}>
          {initialDesign ? "Reset to shared design" : "Reset"}
        </button>
        <button type="button" className="tool-button secondary" onClick={share}>Copy redesign link</button>
        <button type="button" className="tool-button secondary" onClick={downloadReview}>Download review</button>
      </div>
      {notice && (
        <div className="simulator-share">
          <p role="status">{notice.message}</p>
          {notice.link && (
            <input type="url" aria-label="Redesign link" readOnly value={notice.link}
              onFocus={(event) => event.currentTarget.select()} />
          )}
        </div>
      )}

      {original.parts.map((baseline) => {
        const { index } = baseline;
        const part = design.parts[index];
        const weight = weightInput(part);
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
            {row && sleeveIndexes.has(index) && (
              <SleeveCheck details={part.sleeve ?? {}} material={row.material} onChange={(sleeve) => update(index, { sleeve })} />
            )}
          </fieldset>
        );
      })}
    </section>
  );
}
