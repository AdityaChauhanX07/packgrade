import { useId } from "react";
import type { Material } from "../lib/engine/materials";
import { trackedSleeveProtocols, type SleeveDetails } from "../lib/sleeve-guidance";
import {
  evidenceUrl, isSleeveTestStatus, sleeveProtocols, sleeveTestStatuses, type SleeveProtocol, type SleeveTest,
} from "../lib/sleeve-tests";

type Props = {
  details: SleeveDetails;
  material: Material;
  onChange: (details: SleeveDetails) => void;
};

export function SleeveTestTracker({ details, material, onChange }: Props) {
  const id = useId();
  const protocols = trackedSleeveProtocols(details, material);
  const tests = details.tests ?? {};
  const recorded = Object.keys(tests).length;

  function update(protocol: SleeveProtocol, record: SleeveTest) {
    const next = { ...tests };
    if (record.status || record.evidence?.trim()) next[protocol] = record;
    else delete next[protocol];
    onChange({ ...details, tests: next });
  }

  return (
    <details className="sleeve-test-tracker">
      <summary>Track sleeve tests{recorded > 0 && ` (${recorded} recorded)`}</summary>
      <p>Copy a new redesign link to share your updates. Changing the sleeve material clears its test records.</p>
      {[...protocols].map((protocol) => {
        const { label, url } = sleeveProtocols[protocol];
        const record = tests[protocol] ?? {};
        const evidence = evidenceUrl(record.evidence);
        const invalid = Boolean(record.evidence?.trim() && !evidence);
        const errorId = `${id}-${protocol}-error`;

        return (
          <fieldset key={protocol} className="sleeve-test">
            <legend><a href={url}>{label}</a></legend>
            <label>
              Status
              <select value={record.status ?? ""} onChange={(event) => {
                const value = event.target.value;
                update(protocol, { ...record, status: isSleeveTestStatus(value) ? value : undefined });
              }}>
                <option value="">Not tracked</option>
                {Object.entries(sleeveTestStatuses).map(([value, name]) => <option value={value} key={value}>{name}</option>)}
              </select>
            </label>
            <div>
              <label>
                Evidence link
                <input type="url" value={record.evidence ?? ""} aria-invalid={invalid} aria-describedby={invalid ? errorId : undefined}
                  onChange={(event) => update(protocol, { ...record, evidence: event.target.value })} />
              </label>
              {invalid && <small id={errorId}>Use a full HTTP or HTTPS URL.</small>}
              {evidence && <small><a href={evidence} target="_blank" rel="noreferrer">Open evidence for {protocol}</a></small>}
            </div>
          </fieldset>
        );
      })}
    </details>
  );
}
