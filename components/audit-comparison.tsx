"use client";

import { useState } from "react";
import { auditComparisonCsv, compareAudits, type AuditComparisonProduct } from "../lib/audit-comparison";
import { downloadCsv } from "../lib/csv";
import type { SavedAudit } from "../lib/saved-audits";
import { GradeBadge, grams, percent } from "./grade-display";
import { SnapshotDate } from "./snapshot-date";

const savedDate = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "medium" });
const whole = new Intl.NumberFormat("en");
const tonnes = new Intl.NumberFormat("en", { maximumFractionDigits: 4 });
const signedTonnes = new Intl.NumberFormat("en", { maximumFractionDigits: 4, signDisplay: "exceptZero" });

const changeLabels = {
  improved: "Improved",
  declined: "Declined",
  unchanged: "Same grade",
  added: "Added",
  removed: "Removed",
  unavailable: "Grade unavailable",
};

function ProductAuditCell({ product }: { product?: AuditComparisonProduct }) {
  if (!product) return <td>Outside catalogue</td>;
  const { row, unitsPerYear } = product;
  return (
    <td>
      {row?.status === "graded" ? (
        <>
          <span className="audit-compare-grade"><GradeBadge grade={row.grade} /> {percent(row.score)}</span>
          <small>{grams(row.beforeGrams)} waste per pack</small>
        </>
      ) : (row?.message ?? "Unchecked")}
      <small>{unitsPerYear === null ? "Yearly units missing" : `${whole.format(unitsPerYear)} units/year`}</small>
      {row?.capturedAt && <small>Snapshot from <SnapshotDate at={row.capturedAt} /></small>}
    </td>
  );
}

export function AuditComparison({ audits }: { audits: SavedAudit[] }) {
  const [baselineId, setBaseline] = useState(audits[1].id);
  const [followUpId, setFollowUp] = useState(audits[0].id);
  const baseline = audits.find(({ id }) => id === baselineId);
  const followUp = audits.find(({ id }) => id === followUpId);
  const comparison = baseline && followUp && baseline !== followUp ? compareAudits(baseline, followUp) : null;
  const options = audits.map(({ id, name, savedAt }) => (
    <option value={id} key={id}>{name} · {savedDate.format(new Date(savedAt))}</option>
  ));

  return (
    <details className="audit-compare" id="compare-audits" open>
      <summary>Compare saved audits</summary>
      <div className="audit-compare-controls">
        <label>
          Baseline audit
          <select value={baseline?.id ?? ""} onChange={(event) => setBaseline(event.target.value)}>
            <option value="" disabled>Choose an audit</option>
            {options}
          </select>
        </label>
        <label>
          Follow-up audit
          <select value={followUp?.id ?? ""} onChange={(event) => setFollowUp(event.target.value)}>
            <option value="" disabled>Choose an audit</option>
            {options}
          </select>
        </label>
        <button type="button" className="tool-button secondary" disabled={!comparison} onClick={() => {
          setBaseline(followUpId);
          setFollowUp(baselineId);
        }}>Swap audits</button>
      </div>
      {comparison && baseline && followUp ? (
        <>
          <dl className="report-metrics">
            <div><dt>Grades improved</dt><dd>{comparison.grades.improved}</dd></div>
            <div><dt>Grades declined</dt><dd>{comparison.grades.declined}</dd></div>
            <div><dt>Same grade</dt><dd>{comparison.grades.unchanged}</dd></div>
          </dl>
          <section className="audit-compare-waste" aria-labelledby="audit-waste-heading">
            <h3 id="audit-waste-heading">Annual non-recyclable packaging</h3>
            {comparison.annual.matched > 0 ? (
              <>
                <dl className="report-metrics">
                  <div><dt>Baseline</dt><dd>{tonnes.format(comparison.annual.before)} t/year</dd></div>
                  <div><dt>Follow-up</dt><dd>{tonnes.format(comparison.annual.after)} t/year</dd></div>
                  <div><dt>Change</dt><dd>{signedTonnes.format(comparison.annual.after - comparison.annual.before)} t/year</dd></div>
                </dl>
                <dl className="audit-change-breakdown">
                  <div><dt>Yearly units changed</dt><dd>{signedTonnes.format(comparison.annual.volumeChange)} t/year</dd></div>
                  <div><dt>Packaging changed</dt><dd>{signedTonnes.format(comparison.annual.packagingChange)} t/year</dd></div>
                </dl>
                <p className="tool-intro">Volume changes use the baseline packaging weight. Packaging changes use follow-up yearly units.</p>
                <p className="tool-intro">
                  Covers {comparison.annual.matched} of {comparison.products.length} barcodes. A barcode needs a grade and yearly units in both audits to count.
                  Estimates use the packaging before suggested changes.
                </p>
              </>
            ) : (
              <p className="tool-intro">Annual change needs at least one barcode with a grade and yearly units in both audits.</p>
            )}
          </section>
          <div className="tool-actions">
            <button type="button" className="tool-button secondary"
              onClick={() => downloadCsv("packgrade-audit-comparison.csv", auditComparisonCsv(baseline, followUp))}>
              Export comparison CSV
            </button>
          </div>
          <div className="parts-table-wrap" role="region" aria-label="Saved audit comparison table" tabIndex={0}>
            <table className="parts-table audit-compare-table">
              <thead>
                <tr>
                  <th scope="col">Product</th><th scope="col">Baseline</th><th scope="col">Follow-up</th>
                  <th scope="col">Grade change</th><th scope="col">Waste change (t/year)</th>
                </tr>
              </thead>
              <tbody>
                {comparison.products.map(({ code, name, baseline, followUp, change, tonnesChange }) => (
                  <tr key={code}>
                    <th scope="row"><strong>{name ?? code}</strong>{name && <small>{code}</small>}</th>
                    <ProductAuditCell product={baseline} />
                    <ProductAuditCell product={followUp} />
                    <td data-change={change}>{changeLabels[change]}</td>
                    <td>{tonnesChange === null ? "—" : signedTonnes.format(tonnesChange)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : <p className="tool-intro" role="status">Choose two different saved audits.</p>}
    </details>
  );
}
