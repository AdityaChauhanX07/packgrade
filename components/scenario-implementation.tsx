"use client";

import { useEffect, useState } from "react";
import { scenarioChecklist, type AuditScenario } from "../lib/audit-scenario";
import {
  implementationStatuses, readScenarioStatuses, scenarioStatusPrefix, storeScenarioStatus,
  type ImplementationStatus, type SavedScenario,
} from "../lib/saved-audits";

type Props = { scenario: SavedScenario; products: readonly AuditScenario[] };

export function ScenarioImplementation({ scenario, products }: Props) {
  const [statuses, setStatuses] = useState<ReadonlyMap<string, ImplementationStatus>>(() => new Map());
  const [notice, setNotice] = useState("");
  const id = scenario.id;

  useEffect(() => {
    const prefix = scenarioStatusPrefix(id);
    function refresh(event?: StorageEvent) {
      if (event?.key && !event.key.startsWith(prefix)) return;
      try {
        setStatuses(readScenarioStatuses(localStorage, id));
      } catch {
        setNotice("Implementation statuses are unavailable in this browser.");
      }
    }
    refresh();
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, [id]);

  function changeStatus(code: string, name: string, status: ImplementationStatus | "") {
    try {
      storeScenarioStatus(localStorage, id, code, status);
      setStatuses(readScenarioStatuses(localStorage, id));
      setNotice(`Saved implementation status for ${name}.`);
    } catch {
      setNotice(`The implementation status for ${name} could not be saved.`);
    }
  }

  const { items } = scenarioChecklist(products, scenario.fixes);
  const implemented = items.filter(({ code }) => statuses.get(code) === "implemented").length;

  return (
    <section id="scenario-implementation" className="scenario-implementation" aria-labelledby="scenario-implementation-heading">
      <h4 id="scenario-implementation-heading">Implementation status for {scenario.name}</h4>
      {items.length ? (
        <>
          <p className="tool-intro">{implemented} of {items.length} products implemented.</p>
          <ul>
            {items.map(({ code, row, fixes }) => (
              <li key={code}>
                <div>
                  <strong>{row.name}</strong>
                  <span>{fixes.join(" · ")}</span>
                </div>
                <select aria-label={`Implementation status for ${row.name} (${code})`} value={statuses.get(code) ?? ""}
                  onChange={(event) => changeStatus(code, row.name, event.target.value as ImplementationStatus | "")}>
                  <option value="">Untracked</option>
                  {Object.entries(implementationStatuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </li>
            ))}
          </ul>
        </>
      ) : <p className="tool-intro">This scenario has no available fixes to track.</p>}
      <p role="status" className="tool-intro" hidden={!notice}>{notice}</p>
    </section>
  );
}
