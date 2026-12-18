"use client";

import Link from "next/link";
import { useState } from "react";
import { summariseAudit, type AuditRow } from "../lib/audit";
import { auditScenarios, projectAudit, summariseProjection } from "../lib/audit-scenario";
import type { SavedAudit } from "../lib/saved-audits";
import { GradeBadge, grams } from "./grade-display";
import { SavedAuditScenarios } from "./saved-audit-scenarios";
import { SnapshotDate } from "./snapshot-date";

const tonnes = new Intl.NumberFormat("en", { maximumFractionDigits: 4 });

type Props = {
  rows: readonly AuditRow[];
  volumes: ReadonlyMap<string, number | null>;
  beforeTonnes: number;
  hasVolumes: boolean;
  running: boolean;
  audit?: SavedAudit;
  ensureAudit: () => SavedAudit;
};

export function AuditScenario({ rows, volumes, beforeTonnes, hasVolumes, running, audit, ensureAudit }: Props) {
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set());
  const scenarios = auditScenarios(rows, volumes);
  if (!scenarios.length) return null;

  const projections = projectAudit(scenarios, selected);
  const byCode = new Map(projections.map((projection) => [projection.code, projection]));
  const { avoidedTonnes, missingVolumes } = summariseProjection(projections);
  const noDropIns = rows.filter((row) => row.status === "graded" && !row.changes.length);
  const unchanged = summariseAudit(noDropIns, volumes);
  const all = scenarios.flatMap(({ options }) => options.map(({ key }) => key));

  function choose(key: string, checked: boolean) {
    setSelected((previous) => {
      const next = new Set(previous);
      if (checked) next.add(key);
      else next.delete(key);
      return next;
    });
  }

  return (
    <section className="audit-actions" aria-labelledby="audit-actions-heading">
      <h3 id="audit-actions-heading">What-if packaging fixes</h3>
      <p className="tool-intro">Choose fixes to preview their impact. Products with the largest estimated annual savings appear first.</p>
      <div className="tool-actions">
        <button type="button" className="tool-button secondary" disabled={selected.size === all.length}
          onClick={() => setSelected(new Set(all))}>Select all fixes</button>
        <button type="button" className="tool-button secondary" disabled={!selected.size}
          onClick={() => setSelected(new Set())}>Clear fixes</button>
      </div>
      <div className="audit-fix-grid">
      <aside className="audit-fix-summary" role="status">
        {hasVolumes ? (
          <dl className="report-metrics">
            <div><dt>Projected non-recyclable tonnes per year</dt><dd>{tonnes.format(beforeTonnes - avoidedTonnes)}</dd></div>
            <div><dt>Tonnes avoided per year</dt><dd>{tonnes.format(avoidedTonnes)}</dd></div>
          </dl>
        ) : <p className="tool-intro">Annual projections need yearly units for graded products.</p>}
        {hasVolumes && missingVolumes > 0 && (
          <p className="tool-intro">Annual totals exclude {missingVolumes} selected {missingVolumes === 1 ? "product" : "products"} without yearly units.</p>
        )}
        {noDropIns.length > 0 && <p className="tool-intro">
          {noDropIns.length} without a suggested drop-in
          {unchanged.withVolumes > 0 && ` · ${tonnes.format(unchanged.beforeTonnes)} t/year with supplied volumes`}
        </p>}
      </aside>
      <ol className="audit-fix-list">
        {scenarios.map(({ row, plan, options, potential }) => {
          const projection = byCode.get(row.code);
          return (
            <li key={row.code}>
              <div>
                <Link id={`fixes-${row.code}`} href={`/p/${row.code}`} prefetch={false}>{row.name}</Link>
                {potential !== null && (
                  <strong className="audit-potential">{potential > 0 && potential < 0.0001 ? "<0.0001" : tonnes.format(potential)} t/year estimated</strong>
                )}
                {row.capturedAt && <small>Snapshot from <SnapshotDate at={row.capturedAt} /></small>}
                {row.confidence === "low" && <small className="confidence-warning">Low confidence · Check the part data before acting</small>}
              </div>
              {!plan && <small>{row.changes.join(", ")} · Rerun this audit to choose individual parts.</small>}
              <div className="audit-fix-options" role="group" aria-labelledby={`fixes-${row.code}`}>
                {options.map(({ key, label }) => (
                  <label key={key}>
                    <input type="checkbox" checked={selected.has(key)} onChange={(event) => choose(key, event.target.checked)} />
                    {label}
                  </label>
                ))}
              </div>
              {projection && (
                <div className="audit-projection">
                  {projection.grade && <GradeBadge grade={projection.grade} />}
                  <span>{grams(projection.wasteGrams)} projected waste per pack</span>
                </div>
              )}
            </li>
          );
        })}
      </ol>
      </div>
      {!running && (
        <SavedAuditScenarios audit={audit} ensureAudit={ensureAudit} selected={selected} products={scenarios}
          beforeTonnes={beforeTonnes} hasVolumes={hasVolumes} onOpen={setSelected} />
      )}
    </section>
  );
}
