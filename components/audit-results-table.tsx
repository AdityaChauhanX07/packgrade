"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { annualTonnes, type AuditRow } from "../lib/audit";
import { auditRedesignPrefix, readAuditRedesigns, removeAuditRedesign, storeAuditRedesign, type AuditRedesign } from "../lib/audit-redesigns";
import { auditTestChecklistCsv } from "../lib/audit-test-checklist";
import { downloadCsv } from "../lib/csv";
import type { SavedAudit } from "../lib/saved-audits";
import { GradeBadge, percent } from "./grade-display";
import { SnapshotDate } from "./snapshot-date";

const tonnes = new Intl.NumberFormat("en", { maximumFractionDigits: 4 });
const whole = new Intl.NumberFormat("en");

type Props = { rows: readonly AuditRow[]; volumes: ReadonlyMap<string, number | null>; audit?: SavedAudit };

function testCounts({ recorded, planned, inProgress, completed }: AuditRedesign) {
  const unset = recorded - planned - inProgress - completed;
  return [planned && `${planned} planned`, inProgress && `${inProgress} in progress`, unset && `${unset} without a status`].filter(Boolean).join(" · ");
}

export function AuditResultsTable({ rows, volumes, audit }: Props) {
  const [links, setLinks] = useState(() => new Map<string, AuditRedesign>());
  const [editing, setEditing] = useState<AuditRow>();
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const fromButton = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!audit) return;
    const saved = audit;
    const prefix = auditRedesignPrefix(saved.id);
    function refresh(event?: StorageEvent) {
      if (event?.key && event.key !== saved.id && !event.key.startsWith(prefix)) return;
      try {
        setLinks(readAuditRedesigns(localStorage, saved));
      } catch {
        setNotice("Linked redesigns are unavailable in this browser.");
      }
    }
    refresh();
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, [audit]);

  const totals = [...links.values()].reduce((counts, link) => ({
    recorded: counts.recorded + link.recorded, completed: counts.completed + link.completed,
  }), { recorded: 0, completed: 0 });

  const rankedRows = rows.map((row) => {
    const volume = volumes.get(row.code);
    return {
      row, volume,
      before: row.status === "graded" ? annualTonnes(row.beforeGrams, volume) : null,
      after: row.status === "graded" ? annualTonnes(row.afterGrams, volume) : null,
    };
  }).sort((first, second) => (second.before ?? -1) - (first.before ?? -1));
  const maxTonnes = rankedRows[0]?.before ?? 0;

  function edit(row: AuditRow, trigger: HTMLButtonElement) {
    fromButton.current = trigger;
    setEditing(row);
    const linked = links.get(row.code);
    setValue(linked ? `/redesign${linked.hash}` : "");
    setError("");
    setNotice("");
    requestAnimationFrame(() => input.current?.focus());
  }

  function closeEditor() {
    setEditing(undefined);
    setError("");
    requestAnimationFrame(() => fromButton.current?.focus());
  }

  function saveLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!audit || !editing) return;
    try {
      const { redesign, error: invalid } = storeAuditRedesign(localStorage, audit, editing.code, value.trim());
      if (!redesign) {
        setError(invalid);
        return;
      }
      setLinks((prior) => new Map(prior).set(editing.code, redesign));
      setNotice(`Linked redesign for ${editing.name || editing.code}.`);
      closeEditor();
    } catch {
      setError("The redesign link could not be saved in this browser.");
    }
  }

  function removeLink() {
    if (!audit || !editing) return;
    try {
      removeAuditRedesign(localStorage, audit.id, editing.code);
      setLinks((prior) => {
        const next = new Map(prior);
        next.delete(editing.code);
        return next;
      });
      setNotice(`Removed redesign link for ${editing.name || editing.code}.`);
      closeEditor();
    } catch {
      setError("The redesign link could not be removed in this browser.");
    }
  }

  function exportTestChecklist() {
    if (!audit) return;
    const csv = auditTestChecklistCsv(audit, links, window.location.origin);
    if (csv) downloadCsv("packgrade-catalogue-test-checklist.csv", csv);
  }

  return (
    <>
      {audit && (
        <div className="audit-redesigns">
          <p className="tool-intro">
            {links.size} of {rows.length} products have a linked redesign.
            {totals.recorded > 0 && ` ${totals.completed} of ${totals.recorded} recorded tests completed.`}
          </p>
          {links.size > 0 && (
            <div className="tool-actions">
              <button type="button" className="tool-button secondary" onClick={exportTestChecklist}>Export test checklist</button>
            </div>
          )}
          {editing && (
            <form className="audit-save" id="audit-redesign-editor" onSubmit={saveLink}>
              <label htmlFor="audit-redesign-link">Redesign link for {editing.name || editing.code}</label>
              <div className="tool-actions">
                <input id="audit-redesign-link" ref={input} type="text" inputMode="url" required value={value}
                  aria-invalid={Boolean(error)} aria-describedby={error ? "audit-redesign-hint audit-redesign-error" : "audit-redesign-hint"}
                  onChange={(event) => { setValue(event.target.value); setError(""); }} />
                <button type="submit" className="tool-button">Save link</button>
                <button type="button" className="tool-button secondary" onClick={closeEditor}>Cancel</button>
                {links.has(editing.code) && <button type="button" className="tool-button secondary" onClick={removeLink}>Remove link</button>}
              </div>
              <p id="audit-redesign-hint" className="tool-intro">Paste a link from the redesign simulator. Update the link here when its test progress changes.</p>
              {error && <p role="alert" id="audit-redesign-error" className="barcode-error">{error}</p>}
            </form>
          )}
          <p role="status" className="tool-intro" hidden={!notice}>{notice}</p>
        </div>
      )}
      <div className="parts-table-wrap" role="region" aria-label="Catalogue results table" tabIndex={0}>
        <table className={audit ? "parts-table audit-table audit-table-with-redesigns" : "parts-table audit-table"}>
          <thead>
            <tr>
              <th scope="col">Product</th>{audit && <th scope="col">Redesign tests</th>}
              <th scope="col">Grade</th><th scope="col">Yearly units</th>
              <th scope="col">Tonnes per year</th><th scope="col">After drop-ins</th>
            </tr>
          </thead>
          <tbody>
            {rankedRows.map(({ row, volume, before, after }) => {
              const linked = links.get(row.code);
              const pending = linked && testCounts(linked);
              const active = editing?.code === row.code;
              const buttonLabel = linked ? "Change link" : "Link redesign";
              const product = row.name || row.code;
              return (
                <tr key={row.code}>
                  <th scope="row">
                    {row.name ? <Link href={`/p/${row.code}`}>{row.name}</Link> : <strong>{row.code}</strong>}
                    {row.name && <small>{row.code}</small>}
                    {row.capturedAt && <small>Snapshot from <SnapshotDate at={row.capturedAt} /></small>}
                    {row.status !== "graded" && <small>{row.message} <strong>Not counted in annual totals.</strong></small>}
                    {row.status === "graded" && !row.changes.length && <small className="status-tag no-drop-in">No drop-in suggested</small>}
                  </th>
                  {audit && (
                    <td className="audit-redesign-cell">
                      {linked && <>
                        <Link href={`/redesign${linked.hash}`} prefetch={false} aria-label={`Open redesign for ${product}`}>Open redesign</Link>
                        <small>{linked.recorded ? `${linked.completed} of ${linked.recorded} recorded tests completed` : "No recorded tests"}</small>
                        {pending && <small>{pending}</small>}
                      </>}
                      <button type="button" className="tool-button secondary" aria-label={`${buttonLabel} for ${product}`}
                        aria-expanded={active} aria-controls={active ? "audit-redesign-editor" : undefined}
                        onClick={(event) => active ? closeEditor() : edit(row, event.currentTarget)}>{buttonLabel}</button>
                    </td>
                  )}
                  <td>{row.status === "graded" ? <span className="audit-row-grade"><GradeBadge grade={row.grade} /> {percent(row.score)}</span> : "—"}</td>
                  <td>{volume == null ? "—" : whole.format(volume)}</td>
                  <td>
                    {before === null ? "—" : tonnes.format(before)}
                    {before !== null && before > 0 && after !== null && maxTonnes > 0 &&
                      <div className="audit-waste-bar" style={{ width: `${100 * before / maxTonnes}%` }} aria-hidden="true">
                        <span style={{ width: `${Math.min(100, 100 * after / before)}%` }} />
                      </div>}
                  </td>
                  <td>{after === null ? "—" : tonnes.format(after)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
