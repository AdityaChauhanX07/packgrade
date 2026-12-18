"use client";

import { useState } from "react";
import { compareAuditScenarios, type AuditScenario } from "../lib/audit-scenario";
import type { SavedScenario } from "../lib/saved-audits";

const savedDate = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "medium" });
const tonnes = new Intl.NumberFormat("en", { maximumFractionDigits: 4 });

type Props = {
  saved: readonly SavedScenario[];
  products: readonly AuditScenario[];
  beforeTonnes: number;
  hasVolumes: boolean;
};

export function ScenarioComparison({ saved, products, beforeTonnes, hasVolumes }: Props) {
  const [firstId, setFirst] = useState(saved[1].id);
  const [secondId, setSecond] = useState(saved[0].id);
  const first = saved.find(({ id }) => id === firstId);
  const second = saved.find(({ id }) => id === secondId);
  const comparison = first && second && first !== second ? compareAuditScenarios(products, first.fixes, second.fixes) : null;
  const projections = comparison && first && second ? [
    { scenario: first, ...comparison.first }, { scenario: second, ...comparison.second },
  ] : [];
  const options = saved.map(({ id, name, savedAt }) => (
    <option value={id} key={id}>{name} · {savedDate.format(new Date(savedAt))}</option>
  ));

  const difference = comparison ? comparison.second.avoidedTonnes - comparison.first.avoidedTonnes : 0;

  return (
    <details className="audit-compare scenario-compare">
      <summary>Compare saved scenarios</summary>
      <div className="audit-compare-controls">
        <label>
          First scenario
          <select value={first?.id ?? ""} onChange={(event) => setFirst(event.target.value)}>
            <option value="" disabled>Choose a scenario</option>
            {options}
          </select>
        </label>
        <label>
          Second scenario
          <select value={second?.id ?? ""} onChange={(event) => setSecond(event.target.value)}>
            <option value="" disabled>Choose a scenario</option>
            {options}
          </select>
        </label>
        <button type="button" className="tool-button secondary" disabled={!comparison} onClick={() => {
          setFirst(secondId);
          setSecond(firstId);
        }}>Swap scenarios</button>
      </div>
      {comparison ? (
        <>
          <div className="scenario-projections" role="status">
            {projections.map(({ scenario, selected, avoidedTonnes, missingVolumes, unavailable }) => (
              <section key={scenario.id} aria-label={`${scenario.name} projection`}>
                <h4>{scenario.name}</h4>
                <dl className="report-metrics">
                  {hasVolumes && <>
                    <div><dt>Tonnes avoided per year</dt><dd>{tonnes.format(avoidedTonnes)}</dd></div>
                    <div><dt>Projected non-recyclable tonnes per year</dt><dd>{tonnes.format(beforeTonnes - avoidedTonnes)}</dd></div>
                  </>}
                  <div><dt>Fix selections</dt><dd>{selected.size}</dd></div>
                </dl>
                {hasVolumes && missingVolumes > 0 && (
                  <p className="tool-intro">Annual totals exclude {missingVolumes} selected {missingVolumes === 1 ? "product" : "products"} without yearly units.</p>
                )}
                {unavailable > 0 && (
                  <p className="tool-intro">{unavailable} saved {unavailable === 1 ? "selection is" : "selections are"} unavailable.</p>
                )}
              </section>
            ))}
          </div>
          {hasVolumes ? (
            <p className="scenario-delta">
              {Math.abs(difference) < 0.00005 ? "Both scenarios avoid the same estimated tonnes per year."
                : `${difference > 0 ? second?.name : first?.name} avoids ${tonnes.format(Math.abs(difference))} t/year more than ${difference > 0 ? first?.name : second?.name}.`}
            </p>
          ) : <p className="tool-intro">Annual projections need yearly units for graded products.</p>}
          {comparison.differences.length > 0 ? (
            <div className="parts-table-wrap" role="region" aria-label="Scenario fix differences" tabIndex={0}>
              <table className="parts-table scenario-differences">
                <thead>
                  <tr><th scope="col">Product</th><th scope="col">First scenario only</th><th scope="col">Second scenario only</th></tr>
                </thead>
                <tbody>
                  {comparison.differences.map(({ code, name, firstOnly, secondOnly }) => (
                    <tr key={code}>
                      <th scope="row">{name}<small>{code}</small></th>
                      <td>{firstOnly.join(" · ") || "—"}</td>
                      <td>{secondOnly.join(" · ") || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="tool-intro">Both scenarios use the same available fixes.</p>}
        </>
      ) : <p className="tool-intro" role="status">Choose two different saved scenarios.</p>}
    </details>
  );
}
