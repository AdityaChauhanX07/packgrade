"use client";

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import {
  auditCsv, auditLimit, parseCatalogue, summariseAudit, type AuditInput, type AuditRow,
} from "../lib/audit";
import { completedAuditRows, createAuditRunner } from "../lib/audit-runner";
import { downloadCsv } from "../lib/csv";
import { gradeBands } from "../lib/engine/grade";
import { formatCatalogue, readSavedAudits, removeSavedAudit, savedAuditPrefix, storeAudit, type SavedAudit } from "../lib/saved-audits";
import { AuditComparison } from "./audit-comparison";
import { AuditResultsTable } from "./audit-results-table";
import { AuditScenario } from "./audit-scenario";
import { GradeBadge } from "./grade-display";

const tonnes = new Intl.NumberFormat("en", { maximumFractionDigits: 4 });
const savedDate = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" });
const maxCsvBytes = 256 * 1024;

export function CatalogueAudit({ demoCatalogue }: { demoCatalogue: string }) {
  const [input, setInput] = useState("");
  const [entries, setEntries] = useState<AuditInput[]>([]);
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [running, setRunning] = useState(false);
  const [waiting, setWaiting] = useState<number | null>(null);
  const [inputError, setInputError] = useState("");
  const [notice, setNotice] = useState("");
  const [importing, setImporting] = useState(false);
  const [importNotice, setImportNotice] = useState("");
  const [auditName, setAuditName] = useState("");
  const [auditId, setAuditId] = useState<string>();
  const [savedAudits, setSavedAudits] = useState<SavedAudit[]>([]);
  const [saveNotice, setSaveNotice] = useState("");
  const [storageError, setStorageError] = useState("");
  const [scenarioId, setScenarioId] = useState(0);
  const [runner] = useState(() => createAuditRunner());
  const active = useRef<AbortController | null>(null);
  const upload = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLElement>(null);

  useEffect(() => {
    function refreshSaved(event?: StorageEvent) {
      if (event?.key && !event.key.startsWith(savedAuditPrefix)) return;
      try {
        setSavedAudits(readSavedAudits(localStorage));
        setStorageError("");
      } catch {
        setStorageError("Saved audits are unavailable in this browser.");
      }
    }
    refreshSaved();
    window.addEventListener("storage", refreshSaved);
    return () => {
      window.removeEventListener("storage", refreshSaved);
      active.current?.abort();
    };
  }, []);

  const volumes = new Map(entries.map(({ code, unitsPerYear }) => [code, unitsPerYear]));
  const summary = summariseAudit(rows, volumes);
  const savedAudit = savedAudits.find(({ id }) => id === auditId);
  const completed = completedAuditRows(rows);
  const annualChange = summary.afterTonnes - summary.beforeTonnes;
  const inputCount = parseCatalogue(input).entries?.length;
  const hasFixes = rows.some((row) => row.status === "graded" && row.changes.length > 0);

  function audit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (active.current || importing) return;
    const catalogue = parseCatalogue(input);
    if (!catalogue.entries) {
      setInputError(catalogue.error);
      return;
    }

    setInputError("");
    setEntries(catalogue.entries);
    setRows([]);
    setAuditId(undefined);
    setScenarioId((id) => id + 1);
    void runAudit(catalogue.entries);
  }

  function resumeAudit() {
    if (active.current || importing || completed >= entries.length) return;
    if (completed < rows.length) setRows(rows.slice(0, completed));
    // New results belong to the working copy, including when the source was a saved audit.
    setAuditId(undefined);
    void runAudit(entries.slice(completed));
  }

  async function runAudit(pending: readonly AuditInput[]) {
    const controller = new AbortController();
    active.current = controller;
    setNotice("");
    setSaveNotice("");
    setRunning(true);

    try {
      const outcome = await runner.run(pending, {
        signal: controller.signal,
        onRow: (row) => setRows((prior) => [...prior, row]),
        onWait: setWaiting,
      });
      if (outcome === "paused") {
        setNotice("Barcode lookups are still busy. Resume the audit when you’re ready.");
      }
    } catch {
      setNotice(controller.signal.aborted
        ? "Audit stopped. Any completed results are still available."
        : "The audit was interrupted. Any completed results are still available.");
    } finally {
      active.current = null;
      setWaiting(null);
      setRunning(false);
    }
  }

  function editCatalogue(next: string) {
    setInput(next);
    setInputError("");
    setImportNotice("");
  }

  async function importCsv(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setImportNotice("");
    if (file.size > maxCsvBytes) {
      setInputError("Choose a CSV file of 256 KB or less.");
      return;
    }
    setImporting(true);
    try {
      const catalogue = parseCatalogue(await file.text());
      if (!catalogue.entries) {
        setInputError(catalogue.error);
        return;
      }
      editCatalogue(formatCatalogue(catalogue.entries));
      const count = catalogue.entries.length;
      setImportNotice(`Loaded ${count} ${count === 1 ? "barcode" : "barcodes"}. Run audit to check them.`);
    } catch {
      setInputError("The CSV file could not be read.");
    } finally {
      setImporting(false);
    }
  }

  function saveCurrentAudit() {
    const saved = storeAudit(localStorage, auditName.trim() || "Catalogue audit", entries, rows, runner.getCooldown());
    setSavedAudits((prior) => [saved, ...prior]);
    if (!savedAudit) setAuditId(saved.id);
    setSaveNotice(`Saved ${saved.name} in this browser.`);
    setStorageError("");
    return saved;
  }

  function saveAudit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (active.current || !rows.length) return;
    try {
      saveCurrentAudit();
    } catch {
      setSaveNotice("The audit could not be saved. You can still export the results as CSV.");
    }
  }

  function openAudit(saved: SavedAudit) {
    editCatalogue(formatCatalogue(saved.entries));
    runner.restoreCooldown(saved.cooldown);
    setEntries(saved.entries);
    setRows(saved.rows);
    setAuditId(saved.id);
    setScenarioId((id) => id + 1);
    setAuditName(saved.name);
    setNotice("");
    setSaveNotice(`Opened ${saved.name}, saved ${savedDate.format(new Date(saved.savedAt))}.`);
    requestAnimationFrame(() => results.current?.focus());
  }

  function removeAudit(saved: SavedAudit) {
    if (!window.confirm(`Remove the saved audit “${saved.name}”? This also removes its saved scenarios and redesign links.`)) return;
    try {
      removeSavedAudit(localStorage, saved.id);
      setSavedAudits((prior) => prior.filter(({ id }) => id !== saved.id));
      setStorageError("");
    } catch {
      setStorageError("The saved audit could not be removed.");
    }
  }

  return (
    <>
      <div className="audit-setup-grid">
      <form className="audit-form" onSubmit={audit}>
        <label htmlFor="catalogue">Barcode and yearly units</label>
        <p id="catalogue-hint">
          Enter or upload up to {auditLimit} barcodes. Use one per line with optional yearly units, or upload a CSV with barcode and units_per_year columns.
          Large live audits can take several minutes.
        </p>
        <textarea id="catalogue" rows={8} spellCheck={false} autoCapitalize="off" disabled={running || importing}
          aria-describedby={inputError ? "catalogue-hint catalogue-error" : "catalogue-hint"} aria-invalid={Boolean(inputError)}
          value={input} onChange={(e) => editCatalogue(e.target.value)} />
        {inputCount !== undefined && <p className="audit-count">{inputCount} of {auditLimit} products entered</p>}
        {inputError && <p role="alert" id="catalogue-error" className="barcode-error">{inputError}</p>}
        <p role="status" hidden={!importNotice}>{importNotice}</p>
        {input === demoCatalogue && <p>Demo volumes are illustrative.</p>}
        <input ref={upload} type="file" accept=".csv,text/csv" aria-label="Catalogue CSV" hidden onChange={importCsv} />
        <div className="tool-actions">
          <button type="submit" className="tool-button" disabled={running || importing}>Run audit</button>
          <button type="button" className="tool-button secondary" disabled={running || importing} onClick={() => upload.current?.click()}>
            {importing ? "Reading CSV…" : "Upload CSV"}
          </button>
          <button type="button" className="tool-button secondary" disabled={running || importing} onClick={() => editCatalogue(demoCatalogue)}>
            Load demo catalogue
          </button>
          {running && <button type="button" className="tool-button secondary" onClick={() => active.current?.abort()}>Stop audit</button>}
        </div>
      </form>

      {storageError && <p role="status" className="tool-intro">{storageError}</p>}
      <div id="saved-audits" className="audit-saved-panel">
      {savedAudits.length > 0 ? (
        <details className="saved-audits" open>
          <summary>Saved audits ({savedAudits.length})</summary>
          <ul>
            {savedAudits.map((saved) => (
              <li key={saved.id}>
                <div>
                  <strong>{saved.name}</strong>
                  <small><time dateTime={saved.savedAt}>{savedDate.format(new Date(saved.savedAt))}</time> · {completedAuditRows(saved.rows)} of {saved.entries.length} checked</small>
                </div>
                <div className="tool-actions">
                  <button type="button" className="tool-button secondary" aria-label={`Open ${saved.name}`}
                    disabled={running || importing} onClick={() => openAudit(saved)}>Open</button>
                  <button type="button" className="tool-button secondary" aria-label={`Remove ${saved.name}`}
                    onClick={() => removeAudit(saved)}>Remove</button>
                </div>
              </li>
            ))}
          </ul>
        </details>
      ) : <section className="saved-audits" aria-label="Saved audits">
        <h2>Saved audits</h2>
        <p className="tool-intro">Save an audit to reopen it or compare results in this browser.</p>
      </section>}
      </div>
      </div>

      {entries.length > 0 && (
        <section ref={results} tabIndex={-1} className="report-section audit-results" aria-labelledby="audit-results-heading">
          <div className="audit-overview-heading">
            <div><p className="spec-label">Catalogue audit</p><h2 id="audit-results-heading">{savedAudit?.name ?? "Audit results"}</h2></div>
            {hasFixes && <a className="tool-button secondary" href="#audit-actions-heading">Plan fixes</a>}
          </div>
          <p className="tool-intro" role="status">
            {completed} of {entries.length} products checked. {summary.graded} graded.
            {running && waiting !== null && ` Waiting ${waiting} ${waiting === 1 ? "second" : "seconds"} before the next live lookup.`}
            {running && waiting === null && completed < entries.length && " Checking the next barcode…"}
            {running && " Keep this tab open until the audit finishes."}
          </p>
          {notice && <p className="tool-intro" role="alert">{notice}</p>}
          {!running && completed < entries.length && (
            <div className="tool-actions">
              <button type="button" className="tool-button" disabled={importing} onClick={resumeAudit}>Resume audit</button>
            </div>
          )}
          {rows.length > 0 && (
            <>
              {summary.withVolumes > 0 && <>
                <div className="audit-headline">
                  <p className="spec-label">Non-recyclable packaging per year</p>
                  <div className="audit-headline-values">
                    <div><small>Current</small><strong>{tonnes.format(summary.beforeTonnes)} t</strong></div>
                    <span aria-hidden="true">→</span>
                    <div><small>With all suggested drop-ins</small><strong>{tonnes.format(summary.afterTonnes)} t</strong></div>
                    <span className="outcome-delta">
                      {Math.abs(annualChange) >= 0.00005 && (annualChange < 0 ? "−" : "+")}{tonnes.format(Math.abs(annualChange))} t/yr
                    </span>
                  </div>
                </div>
                <p className="tool-intro">Annual totals cover {summary.withVolumes} of {summary.graded} graded products with yearly units.</p>
              </>}
              <p className="tool-intro">{summary.belowC} of {summary.graded} graded packs below C.</p>
              <ul className="audit-mix" aria-label="Grade mix">
                {gradeBands.map(({ grade }) => <li key={grade}><GradeBadge grade={grade} /><span>{summary.grades[grade]}</span></li>)}
              </ul>

              <form className="audit-save" onSubmit={saveAudit}>
                <label htmlFor="audit-name">Audit name</label>
                <div className="tool-actions">
                  <input id="audit-name" value={auditName} onChange={(event) => setAuditName(event.target.value)}
                    placeholder="Catalogue audit" maxLength={80} aria-describedby="audit-save-hint" disabled={running} />
                  <button type="submit" className="tool-button secondary" disabled={running}>Save audit</button>
                  <button type="button" className="tool-button secondary"
                    onClick={() => downloadCsv("packgrade-audit.csv", auditCsv(rows, volumes))}>Export CSV</button>
                </div>
                <p className="tool-intro" id="audit-save-hint">Saved audits are stored in this browser.</p>
                <p role="status" className="tool-intro" hidden={!saveNotice}>{saveNotice}</p>
              </form>
              <AuditResultsTable key={savedAudit?.id ?? "working-audit"} rows={rows} volumes={volumes} audit={savedAudit} />
              <AuditScenario key={scenarioId} rows={rows} volumes={volumes} beforeTonnes={summary.beforeTonnes}
                hasVolumes={summary.withVolumes > 0} running={running} audit={savedAudit} ensureAudit={() => savedAudit ?? saveCurrentAudit()} />
            </>
          )}
        </section>
      )}
      {savedAudits.length >= 2 ? <AuditComparison audits={savedAudits} /> :
        <section className="report-section" id="compare-audits">
          <h2>Compare audits</h2>
          <p className="tool-intro">Save two audits to compare their grades and annual packaging estimates.</p>
        </section>}
    </>
  );
}
