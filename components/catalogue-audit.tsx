"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  annualTonnes, auditCsv, auditLimit, parseCatalogue, rankAuditActions, summariseAudit, type AuditInput, type AuditRow,
} from "../lib/audit";
import { gradeBands } from "../lib/engine/grade";
import { GradeBadge, percent } from "./grade-display";
import { SnapshotDate } from "./snapshot-date";

const tonnes = new Intl.NumberFormat("en", { maximumFractionDigits: 4 });
const whole = new Intl.NumberFormat("en");

export function CatalogueAudit({ demoCatalogue }: { demoCatalogue: string }) {
  const [input, setInput] = useState("");
  const [entries, setEntries] = useState<AuditInput[]>([]);
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [running, setRunning] = useState(false);
  const [inputError, setInputError] = useState("");
  const [notice, setNotice] = useState("");
  const active = useRef<AbortController | null>(null);

  useEffect(() => () => active.current?.abort(), []);

  const volumes = new Map(entries.map(({ code, unitsPerYear }) => [code, unitsPerYear]));
  const summary = summariseAudit(rows, volumes);
  const actions = rankAuditActions(rows, volumes);

  async function audit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (active.current) return;
    const catalogue = parseCatalogue(input);
    if (!catalogue.entries) {
      setInputError(catalogue.error);
      return;
    }

    const controller = new AbortController();
    active.current = controller;
    setInputError("");
    setNotice("");
    setEntries(catalogue.entries);
    setRows([]);
    setRunning(true);

    try {
      // Keep each request short enough for serverless function limits on a cold catalogue.
      for (const { code } of catalogue.entries) {
        const response = await fetch("/api/audit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ codes: [code] }),
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("Audit request failed");
        const row = JSON.parse(await response.text()) as AuditRow;
        setRows((prior) => [...prior, row]);
      }
    } catch {
      setNotice(controller.signal.aborted
        ? "Audit stopped. Any completed results are still available."
        : "The audit was interrupted. Any completed results are still available.");
    } finally {
      active.current = null;
      setRunning(false);
    }
  }

  function exportCsv() {
    const csv = new Blob([auditCsv(rows, volumes)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(csv);
    const link = document.createElement("a");
    link.href = url;
    link.download = "packgrade-audit.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1_000);
  }

  return (
    <>
      <form className="audit-form" onSubmit={audit}>
        <label htmlFor="catalogue">Barcode and yearly units</label>
        <p id="catalogue-hint">
          Enter up to {auditLimit} product barcodes, one per line. Add a comma or tab and the yearly units to estimate annual packaging waste.
        </p>
        <textarea id="catalogue" rows={8} spellCheck={false} autoCapitalize="off" disabled={running}
          aria-describedby={inputError ? "catalogue-hint catalogue-error" : "catalogue-hint"} aria-invalid={Boolean(inputError)}
          value={input} onChange={(e) => { setInput(e.target.value); setInputError(""); }} />
        {inputError && <p role="alert" id="catalogue-error" className="barcode-error">{inputError}</p>}
        {input === demoCatalogue && <p>Demo volumes are illustrative.</p>}
        <div className="tool-actions">
          <button type="submit" className="tool-button" disabled={running}>Run audit</button>
          <button type="button" className="tool-button secondary" disabled={running}
            onClick={() => { setInput(demoCatalogue); setInputError(""); }}>
            Load demo catalogue
          </button>
          {running && <button type="button" className="tool-button secondary" onClick={() => active.current?.abort()}>Stop audit</button>}
        </div>
      </form>

      {entries.length > 0 && (
        <section className="report-section audit-results" aria-labelledby="audit-results-heading">
          <h2 id="audit-results-heading">Audit results</h2>
          <p className="tool-intro" role="status">
            {rows.length} of {entries.length} products checked. {summary.graded} graded.
            {running && rows.length < entries.length && " Checking the next barcode…"}
          </p>
          {notice && <p className="tool-intro" role="alert">{notice}</p>}
          {rows.length > 0 && (
            <>
              <dl className="report-metrics audit-metrics">
                <div><dt>Below grade C</dt><dd>{summary.belowC} of {summary.graded}</dd></div>
                {summary.withVolumes > 0 && <>
                  <div><dt>Non-recyclable tonnes per year</dt><dd>{tonnes.format(summary.beforeTonnes)}</dd></div>
                  <div><dt>Tonnes per year after drop-ins</dt><dd>{tonnes.format(summary.afterTonnes)}</dd></div>
                </>}
              </dl>
              {summary.withVolumes > 0 && (
                <p className="tool-intro">Annual totals cover {summary.withVolumes} of {summary.graded} graded products with yearly units.</p>
              )}
              <ul className="audit-mix" aria-label="Grade mix">
                {gradeBands.map(({ grade }) => <li key={grade}><GradeBadge grade={grade} /><span>{summary.grades[grade]}</span></li>)}
              </ul>

              <section className="audit-actions" aria-labelledby="audit-actions-heading">
                <h3 id="audit-actions-heading">Which changes avoid the most waste?</h3>
                {actions.length > 0 ? (
                  <ol>
                    {actions.map((action) => (
                      <li key={action.code}>
                        <div>
                          <Link href={`/p/${action.code}`} prefetch={false}>{action.name}</Link>
                          <span>{action.changes.join(", ")}</span>
                          {action.capturedAt && <small>Snapshot from <SnapshotDate at={action.capturedAt} /></small>}
                          {action.confidence === "low" && <small className="confidence-warning">Low confidence · Check the part data before acting</small>}
                        </div>
                        <strong>{action.avoidedTonnes < 0.0001 ? "<0.0001" : tonnes.format(action.avoidedTonnes)} t/year estimated</strong>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="tool-intro">Annual rankings need a suggested change and yearly units sold.</p>
                )}
              </section>
              <div className="tool-actions">
                <button type="button" className="tool-button secondary" onClick={exportCsv}>Export CSV</button>
              </div>
              <div className="parts-table-wrap" role="region" aria-label="Catalogue results table" tabIndex={0}>
                <table className="parts-table audit-table">
                  <thead>
                    <tr>
                      <th scope="col">Product</th><th scope="col">Grade</th><th scope="col">Yearly units</th>
                      <th scope="col">Tonnes per year</th><th scope="col">After drop-ins</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => {
                      const volume = volumes.get(row.code);
                      const before = row.status === "graded" ? annualTonnes(row.beforeGrams, volume) : null;
                      const after = row.status === "graded" ? annualTonnes(row.afterGrams, volume) : null;
                      return (
                        <tr key={row.code}>
                          <th scope="row">
                            {row.name ? <Link href={`/p/${row.code}`}>{row.name}</Link> : <strong>{row.code}</strong>}
                            {row.name && <small>{row.code}</small>}
                            {row.capturedAt && <small>Snapshot from <SnapshotDate at={row.capturedAt} /></small>}
                            {row.status !== "graded" && <small>{row.message}</small>}
                          </th>
                          <td>{row.status === "graded" ? `${row.grade} · ${percent(row.score)}` : "—"}</td>
                          <td>{volume == null ? "—" : whole.format(volume)}</td>
                          <td>{before === null ? "—" : tonnes.format(before)}</td>
                          <td>{after === null ? "—" : tonnes.format(after)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      )}
    </>
  );
}
