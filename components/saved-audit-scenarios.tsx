"use client";

import { useEffect, useState, type FormEvent } from "react";
import { scenarioChecklistCsv, type AuditScenario } from "../lib/audit-scenario";
import { downloadCsv } from "../lib/csv";
import {
  readSavedScenarios, readScenarioStatuses, removeSavedScenario, scenarioPrefix, storeScenario,
  type SavedAudit, type SavedScenario,
} from "../lib/saved-audits";
import { ScenarioComparison } from "./scenario-comparison";
import { ScenarioImplementation } from "./scenario-implementation";

const savedDate = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "medium" });

type Props = {
  audit?: SavedAudit;
  ensureAudit: () => SavedAudit;
  selected: ReadonlySet<string>;
  products: readonly AuditScenario[];
  beforeTonnes: number;
  hasVolumes: boolean;
  onOpen: (fixes: ReadonlySet<string>) => void;
};

export function SavedAuditScenarios({ audit, ensureAudit, selected, products, beforeTonnes, hasVolumes, onOpen }: Props) {
  const [name, setName] = useState("");
  const [saved, setSaved] = useState<SavedScenario[]>([]);
  const [notice, setNotice] = useState("");
  const [trackingId, setTrackingId] = useState<string>();
  const auditId = audit?.id;

  useEffect(() => {
    if (!auditId) {
      setSaved([]);
      return;
    }
    const id = auditId;
    const prefix = scenarioPrefix(id);
    function refresh(event?: StorageEvent) {
      if (event?.key && event.key !== id && !event.key.startsWith(prefix)) return;
      try {
        setSaved(readSavedScenarios(localStorage, id));
      } catch {
        setNotice("Saved scenarios are unavailable in this browser.");
      }
    }
    refresh();
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, [auditId]);

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected.size || !name.trim()) return;
    try {
      const parent = ensureAudit();
      const scenario = storeScenario(localStorage, parent.id, name.trim(), selected);
      setSaved((prior) => [scenario, ...prior]);
      setName("");
      setNotice(`Saved scenario “${scenario.name}”.`);
    } catch {
      setNotice("The scenario could not be saved in this browser.");
    }
  }

  function open(scenario: SavedScenario) {
    const choices = new Set(products.flatMap(({ options }) => options.map(({ key }) => key)));
    const fixes = new Set(scenario.fixes.filter((fix) => choices.has(fix)));
    onOpen(fixes);
    setName("");
    setNotice(fixes.size === scenario.fixes.length ? `Opened scenario “${scenario.name}”.`
      : `Opened scenario “${scenario.name}” with the fixes still available in this audit.`);
  }

  function exportChecklist(audit: SavedAudit, scenario: SavedScenario) {
    let statuses;
    try {
      statuses = readScenarioStatuses(localStorage, scenario.id);
    } catch {
      setNotice("The checklist could not be exported with its implementation statuses.");
      return;
    }
    const { csv, unavailable } = scenarioChecklistCsv(audit, scenario, products, statuses);
    if (!csv) {
      setNotice("This scenario has no available fixes to export.");
      return;
    }
    downloadCsv("packgrade-scenario-checklist.csv", csv);
    setNotice(unavailable ? "Exported the fixes still available for this scenario." : `Exported the checklist for “${scenario.name}”.`);
  }

  function remove(scenario: SavedScenario) {
    if (!window.confirm(`Remove the saved scenario “${scenario.name}”?`)) return;
    try {
      removeSavedScenario(localStorage, scenario.id);
      setSaved((prior) => prior.filter(({ id }) => id !== scenario.id));
      setNotice(`Removed scenario “${scenario.name}”.`);
    } catch {
      setNotice("The scenario could not be removed.");
    }
  }

  return (
    <>
      <form className="audit-save" onSubmit={save}>
        <label htmlFor="scenario-name">Scenario name</label>
        <div className="tool-actions">
          <input id="scenario-name" value={name} onChange={(event) => setName(event.target.value)}
            placeholder="e.g. Bottle changes" maxLength={80} required aria-describedby="scenario-save-hint" />
          <button type="submit" className="tool-button secondary" disabled={!selected.size || !name.trim()}>Save scenario</button>
        </div>
        <p className="tool-intro" id="scenario-save-hint">
          {audit ? `Scenarios are stored with “${audit.name}” in this browser.` : "Saving a scenario also saves this audit in this browser."}
        </p>
        <p role="status" className="tool-intro" hidden={!notice}>{notice}</p>
      </form>
      {audit && saved.length > 0 && (
        <details className="saved-audits">
          <summary>Saved scenarios ({saved.length})</summary>
          <ul>
            {saved.map((scenario) => (
              <li key={scenario.id}>
                <div>
                  <strong>{scenario.name}</strong>
                  <small><time dateTime={scenario.savedAt}>{savedDate.format(new Date(scenario.savedAt))}</time></small>
                </div>
                <div className="tool-actions">
                  <button type="button" className="tool-button secondary" aria-label={`Open scenario ${scenario.name}`}
                    onClick={() => open(scenario)}>Open</button>
                  <button type="button" className="tool-button secondary" aria-label={`Track implementation for ${scenario.name}`}
                    aria-expanded={trackingId === scenario.id} aria-controls={trackingId === scenario.id ? "scenario-implementation" : undefined}
                    onClick={() => setTrackingId(trackingId === scenario.id ? undefined : scenario.id)}>
                    Track implementation
                  </button>
                  <button type="button" className="tool-button secondary" aria-label={`Export checklist for ${scenario.name}`}
                    onClick={() => exportChecklist(audit, scenario)}>Export checklist</button>
                  <button type="button" className="tool-button secondary" aria-label={`Remove scenario ${scenario.name}`}
                    onClick={() => remove(scenario)}>Remove</button>
                </div>
                {trackingId === scenario.id && <ScenarioImplementation scenario={scenario} products={products} />}
              </li>
            ))}
          </ul>
        </details>
      )}
      {audit && saved.length >= 2 && (
        <ScenarioComparison saved={saved} products={products} beforeTonnes={beforeTonnes} hasVolumes={hasVolumes} />
      )}
    </>
  );
}
