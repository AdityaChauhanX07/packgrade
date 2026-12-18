"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { comparisonPath } from "../lib/compare";
import { downloadText } from "../lib/download";
import { applySwaps, holdEstimatedWeights, type PartSwap } from "../lib/engine/fixes";
import { gradePack, shapeAdjustments, type GradedPart, type GradeReport, type Pack, type PackagingPart } from "../lib/engine/grade";
import { materialClasses, materialRules } from "../lib/engine/materials";
import { materialTaxonomy, shapeTaxonomy } from "../lib/engine/taxonomy";
import { positiveNumber } from "../lib/engine/weights";
import { redesignReviewHtml } from "../lib/redesign-review";
import { createRedesignHash, redesignInputError, weightInput, type RedesignProduct } from "../lib/redesign";
import { petSleeveIndexes } from "../lib/sleeve-guidance";
import { evidenceUrl, sleeveProtocols, type SleeveProtocol } from "../lib/sleeve-tests";
import materials from "../lib/taxonomy/materials.json";
import shapes from "../lib/taxonomy/shapes.json";
import { GradeBadge, GradeLadder, grams, percent } from "./grade-display";
import { MassMap, partWaste } from "./mass-map";
import { ReportConfidence } from "./report-confidence";
import { SleeveCheck } from "./sleeve-check";

const materialOptions = materials
  .filter(({ id }) => materialTaxonomy.inherit(id, materialRules) !== "gas")
  .sort((a, b) => a.name.localeCompare(b.name, "en"));
const shapeOptions = [...shapes].sort((a, b) => a.name.localeCompare(b.name, "en"));
const points = new Intl.NumberFormat("en", { maximumFractionDigits: 1, signDisplay: "exceptZero" });

type Props = {
  product: RedesignProduct;
  details: string;
  brands?: string;
  pack: Pack;
  original: GradeReport;
  dropIns: readonly (PartSwap & { label: string })[];
  initialDesign?: Pack;
  readOnly?: boolean;
};

type Notice = { message: string; link?: string };
type ClearedRecord = { label: string; evidence?: string };

function clearOutdatedSleeveDetails(previous: PackagingPart, part: PackagingPart) {
  if (!part.sleeve || previous === part) return part;
  if (previous.shape !== part.shape) return { ...part, sleeve: undefined };
  if (materialTaxonomy.resolve(previous.material)?.id !== materialTaxonomy.resolve(part.material)?.id) {
    return { ...part, sleeve: { ...part.sleeve, floatResult: undefined, tests: undefined } };
  }
  return part;
}

function RuleTrace({ part }: { part: GradedPart }) {
  const base = materialClasses[part.material].share;
  const applied = Object.entries(shapeAdjustments).filter(([, { reason }]) => part.reasons.includes(reason));
  return (
    <>
      <strong>{percent(part.share)} recyclable</strong>
      {base !== part.share && <span> · {percent(base)} base score</span>}
      <ul className="rule-trace">
        <li><Link href={`/methodology#material-${part.material}`}>{part.reasons[0]}</Link></li>
        {applied.map(([key, { reason }]) => <li key={key}><Link href={`/methodology#shape-${key}`}>{reason}</Link></li>)}
      </ul>
    </>
  );
}

export function PackSimulator({ product, details, brands, pack, original, dropIns, initialDesign, readOnly }: Props) {
  const startDesign = () => initialDesign ?? holdEstimatedWeights(pack, original.parts);
  const [design, setDesign] = useState(startDesign);
  const [selected, setSelected] = useState(dropIns[0]?.partIndex ?? original.parts[0]?.index ?? 0);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [pending, setPending] = useState<{ design: Pack; cleared: ClearedRecord[]; carriesForward: string[] } | null>(null);
  const confirm = useRef<HTMLDialogElement>(null);
  const revised = gradePack(design);
  const byIndex = new Map(revised.parts.map((part) => [part.index, part]));
  const sleeveIndexes = petSleeveIndexes(revised);
  const selectedPart = design.parts[selected];
  const selectedRow = byIndex.get(selected);
  const originalPart = original.parts.find(({ index }) => index === selected);
  const beforeWaste = Math.max(0, original.totalGrams - original.recyclableGrams);
  const waste = Math.max(0, revised.totalGrams - revised.recyclableGrams);
  const displayGrade = revised.grade ?? original.grade;
  const gain = (revised.score ?? 0) - (original.score ?? 0);
  const signedWaste = waste - beforeWaste;
  const didChange = original.parts.some((baseline) => {
    const current = byIndex.get(baseline.index);
    return !current || baseline.materialId !== current.materialId || baseline.shape !== current.shape
      || baseline.units !== current.units || baseline.unitGrams !== current.unitGrams;
  });
  const concerns = [...original.warnings].sort((a, b) =>
    ["high", "medium", "info"].indexOf(a.severity) - ["high", "medium", "info"].indexOf(b.severity));

  useEffect(() => {
    if (pending) confirm.current?.showModal();
  }, [pending]);

  function change(next: Pack) {
    const cleared: ClearedRecord[] = [];
    const carriesForward: string[] = [];
    const parts = next.parts.map((candidate, index) => {
      const previous = design.parts[index];
      const part = clearOutdatedSleeveDetails(previous, candidate);
      const measurements = previous.sleeve;
      const retained = part.sleeve;
      if (part === candidate || !measurements) return part;
      if (measurements.floatResult && !retained?.floatResult) cleared.push({ label: "Float test in water" });
      for (const [id, record] of Object.entries(measurements.tests ?? {})) {
        if (record.status || record.evidence?.trim()) {
          cleared.push({ label: sleeveProtocols[id as SleeveProtocol].label, evidence: record.evidence });
        }
      }
      const fields = [
        ["bottleSize", "Bottle body volume"],
        ["coverage", "APR sleeve coverage"],
        ["recyClassCoverage", "RecyClass non-PET coverage"],
      ] as const;
      for (const [key, label] of fields) {
        if (measurements[key] !== undefined) {
          if (retained?.[key] !== undefined) {
            carriesForward.push(key === "bottleSize" ? label : `${label} (${measurements[key]}%)`);
          } else {
            cleared.push({ label });
          }
        }
      }
      return part;
    });
    setNotice(null);
    if (cleared.length) setPending({ design: { ...next, parts }, cleared, carriesForward });
    else setDesign({ ...next, parts });
  }

  function update(index: number, patch: Partial<PackagingPart>) {
    change({ ...design, parts: design.parts.map((part, row) => row === index ? { ...part, ...patch } : part) });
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
    downloadText(`packgrade-${product.code}-redesign-review.html`, redesignReviewHtml({
      product, design, original, revised, generatedAt: new Date(), methodologyUrl: new URL("/methodology", window.location.origin).href,
    }), "text/html;charset=utf-8");
    setNotice(null);
  }

  return (
    <section className="workbench simulator" aria-label={readOnly ? "Shared redesign" : "Redesign simulator"}>
      <header className="report-summary workbench-heading">
        <div className="report-title">
          <p className="spec-label">{details}</p>
          <h1>{product.name}</h1>
          {brands && <p className="report-note">{brands}</p>}
          <p className="report-note">Design-for-recycling estimate · <Link href="/methodology">How grades work</Link></p>
          <ReportConfidence confidence={revised.confidence} />
          <div className="tool-actions workbench-actions">
            {!readOnly && <button type="button" className="tool-button secondary" onClick={share}>Copy redesign link</button>}
            <button type="button" className="tool-button secondary" onClick={downloadReview}>Download review</button>
            <Link className="tool-button secondary" href={comparisonPath([product.code])} prefetch={false}>Compare this pack</Link>
          </div>
        </div>
        {displayGrade && <GradeLadder grade={displayGrade} original={original} revised={revised} />}
      </header>

      {notice && (
        <div className="simulator-share">
          <p role="status" className="tool-intro">{notice.message}</p>
          {notice.link && <input type="url" aria-label="Redesign link" readOnly value={notice.link}
            onFocus={(event) => event.currentTarget.select()} />}
        </div>
      )}

      <div className="workbench-grid">
        <MassMap report={revised} original={original} selected={selected} onSelect={readOnly ? undefined : setSelected} />
        <aside className="workbench-panel" aria-label={readOnly ? "Redesign impact" : "Change a part"}>
          {!readOnly && <div className="part-editor">
            <p className="spec-label">Change a part</p>
            <div className="part-picker" role="group" aria-label="Packaging parts">
              {original.parts.map((part) => (
                <button key={part.index} type="button" aria-pressed={part.index === selected} onClick={() => setSelected(part.index)}>
                  {part.shapeName}
                </button>
              ))}
            </div>
            <label className="material-control">
              {originalPart?.shapeName ?? "Part"} material
              <select value={materialTaxonomy.resolve(selectedPart.material)?.id ?? ""}
                onChange={(event) => update(selected, { material: event.currentTarget.value })}>
                <option value="">Unspecified</option>
                {materialOptions.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              </select>
            </label>
          </div>}

          <div className="workbench-outcome" role="status" aria-live="polite">
            <div>
              <span className="spec-label">Grade · Recyclable share</span>
              <div className="outcome-values">
                {original.grade && original.score !== null && <span><GradeBadge grade={original.grade} /> {percent(original.score)}</span>}
                <span aria-hidden>→</span>
                {revised.grade && revised.score !== null ? <span><GradeBadge grade={revised.grade} /> {percent(revised.score)}</span> : <span>Ungraded</span>}
              </div>
              {gain !== 0 && revised.score !== null && <span className="outcome-delta">{points.format(gain)} pts</span>}
            </div>
            <div>
              <span className="spec-label">Non-recyclable per pack</span>
              <div className="outcome-values">{grams(beforeWaste)} <span aria-hidden>→</span> {grams(waste)}</div>
              {Math.abs(signedWaste) >= 0.005 && <span className="outcome-delta">{signedWaste < 0 ? "−" : "+"}{grams(Math.abs(signedWaste))}</span>}
            </div>
          </div>

          {!readOnly && selectedRow && <div className="workbench-rule">
            <p className="spec-label">Rule that scored it</p>
            <RuleTrace part={selectedRow} />
            {originalPart && originalPart.share !== selectedRow.share && (
              <details><summary>Original · {percent(originalPart.share)}</summary><RuleTrace part={originalPart} /></details>
            )}
          </div>}
        </aside>
      </div>

      {!readOnly && <div className="tool-actions workbench-tools">
        {dropIns.length > 0 && <button type="button" className="tool-button"
          onClick={() => change(applySwaps(design, dropIns))}>Apply suggested fixes</button>}
        <button type="button" className="tool-button secondary" onClick={() => {
          setNotice(null);
          setDesign(startDesign());
        }}>{initialDesign ? "Reset to shared design" : "Reset"}</button>
        {dropIns.length > 0 && <span>Suggested: {dropIns.map(({ label }) => label).join(", ")}</span>}
      </div>}

      {sleeveIndexes.size > 0 && <nav className="workbench-nav" aria-label="Workbench sections">
        <a href="#workbench-parts">Parts and grade</a>
        <a href="#workbench-checks">Sleeve checks and tests</a>
      </nav>}

      <div className="report-section workbench-parts" id="workbench-parts">
        <h2>Parts</h2>
        {!readOnly && <p className="tool-intro">Edit any part. Clear a weight to use an estimate.</p>}
        {original.parts.map((baseline) => {
          const { index } = baseline;
          const part = design.parts[index];
          const weight = weightInput(part);
          const count = positiveNumber(part.number_of_units ?? baseline.units);
          const invalidCount = !Number.isSafeInteger(count);
          const invalidWeight = weight !== undefined && weight !== "" && positiveNumber(weight) === undefined;
          const row = byIndex.get(index);
          return (
            <div className="part-detail" key={index}>
              <fieldset className="simulator-part" data-selected={!readOnly && index === selected}>
                <legend>
                  {baseline.shapeName}
                  {row && baseline.materialId !== row.materialId && <small>Originally {baseline.materialName}</small>}
                </legend>
                {readOnly ? <p>{row ? `${row.materialName} · ${row.units} × ${grams(row.unitGrams)}` : "Excluded from the estimate"}</p> : <>
                  <label>
                    Shape
                    <select value={shapeTaxonomy.resolve(part.shape)?.id ?? ""} onChange={(event) => update(index, { shape: event.currentTarget.value })}>
                      <option value="">Unspecified</option>
                      {shapeOptions.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
                    </select>
                  </label>
                  <label>
                    Material
                    <select value={materialTaxonomy.resolve(part.material)?.id ?? ""} onChange={(event) => update(index, { material: event.currentTarget.value })}>
                      <option value="">Unspecified</option>
                      {materialOptions.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
                    </select>
                  </label>
                  <label>
                    Count
                    <input type="number" min="1" step="1" value={part.number_of_units ?? baseline.units}
                      aria-invalid={invalidCount} onChange={(event) => update(index, { number_of_units: event.currentTarget.value })} />
                    {invalidCount && <small>Enter a whole number above zero. Using 1 for now.</small>}
                  </label>
                  <label>
                    Weight per part (g)
                    <input type="number" min="0" step="any" value={weight ?? ""} placeholder={row ? String(row.unitGrams) : undefined}
                      aria-invalid={invalidWeight} onChange={(event) => update(index, {
                        weight_specified: event.currentTarget.value || undefined, weight_measured: undefined,
                        weight: undefined, estimatedUnitGrams: undefined,
                      })} />
                    {row?.weightSource === "estimated" && <small>Using an estimate of {grams(row.unitGrams)}.</small>}
                  </label>
                </>}
                <div className="part-score">
                  {row ? <>
                    <span className="part-waste">{grams(partWaste(row))} non-recyclable</span>
                    <RuleTrace part={row} />
                  </> : !readOnly && <span>Excluded from the estimate</span>}
                </div>
              </fieldset>
            </div>
          );
        })}
      </div>

      {concerns.length > 0 && (
        <section className="report-section original-concerns" aria-labelledby="warnings-heading">
          <h2 id="warnings-heading">{didChange || readOnly ? "Original design · recycling concerns" : "Recycling concerns"}</h2>
          <ul className="report-warnings">
            {concerns.map(({ code, partIndex, severity, message }) => {
              const part = original.parts.find(({ index }) => index === partIndex);
              return <li key={`${code}-${partIndex ?? "pack"}`}>
                <span className="status-tag" data-severity={severity}>{severity}</span>
                <span>{part && <strong>{part.shapeName} · </strong>}{message}</span>
              </li>;
            })}
          </ul>
        </section>
      )}

      {sleeveIndexes.size > 0 && (
        <section className="report-section" id="workbench-checks" aria-label="Sleeve checks and tests">
          {[...sleeveIndexes].map((index) => {
            const row = byIndex.get(index);
            return row && <SleeveCheck key={index} details={design.parts[index].sleeve ?? {}} material={row.material}
              readOnly={readOnly} onChange={(sleeve) => update(index, { sleeve })} />;
          })}
        </section>
      )}

      <dialog ref={confirm} className="swap-dialog" aria-labelledby="swap-heading" onClose={() => setPending(null)}>
        <h2 id="swap-heading">Clear sleeve records and apply the change?</h2>
        {pending && <>
          <p>These records belong to the current sleeve and will be cleared.</p>
          <ul>{pending.cleared.map(({ label, evidence }, index) => {
            const url = evidenceUrl(evidence);
            return <li key={index}>{label}{url ? <> · <a href={url} target="_blank" rel="noreferrer">Evidence link</a></> : evidence && " · Evidence entry"}</li>;
          })}</ul>
          {pending.carriesForward.length > 0 && <p>Carried forward: {pending.carriesForward.join(", ")}.</p>}
          <form method="dialog" className="tool-actions">
            <button type="submit" className="tool-button secondary" autoFocus>Cancel</button>
            <button type="submit" className="tool-button" onClick={() => setDesign(pending.design)}>Clear and apply</button>
          </form>
        </>}
      </dialog>
    </section>
  );
}
