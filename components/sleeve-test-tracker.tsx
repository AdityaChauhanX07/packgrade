import { useId } from "react";
import type { Material } from "../lib/engine/materials";
import { recyClassSortingGuidance, sleeveFloatGuidance, sleeveSortingGuidance, trackedSleeveProtocols, type SleeveDetails } from "../lib/sleeve-guidance";
import {
  evidenceUrl, isSleeveTestStatus, sleeveProtocols, sleeveTestStatuses, type SleeveProtocol, type SleeveTest,
} from "../lib/sleeve-tests";

type Props = {
  details: SleeveDetails;
  material: Material;
  onChange: (details: SleeveDetails) => void;
  readOnly?: boolean;
};

export function SleeveTestTracker({ details, material, onChange, readOnly }: Props) {
  const id = useId();
  const protocols = trackedSleeveProtocols(details, material);
  const tests = details.tests ?? {};
  const entries = Object.values(tests);
  const calledFor = [
    { label: "APR coverage", protocols: sleeveSortingGuidance(details, material).protocols },
    { label: "Float test", protocols: sleeveFloatGuidance(details.floatResult).protocols },
    { label: "RecyClass coverage", protocols: recyClassSortingGuidance(details).protocols },
  ];

  function update(protocol: SleeveProtocol, record: SleeveTest) {
    const next = { ...tests };
    if (record.status || record.evidence?.trim()) next[protocol] = record;
    else delete next[protocol];
    onChange({ ...details, tests: next });
  }

  return (
    <section className="sleeve-test-tracker" aria-labelledby={`${id}-title`}>
      <div className="sleeve-checks-heading">
        <h4 id={`${id}-title`}>{readOnly ? "Test records" : "Sleeve tests"}{readOnly && entries.length > 0 && ` (${entries.length} recorded)`}</h4>
        {!readOnly && <span className="status-tag">{entries.length} recorded · {entries.filter(({ status }) => status === "completed").length} completed</span>}
      </div>
      <table className="sleeve-table test-table" role="table">
        <thead role="rowgroup">
          <tr role="row"><th scope="col" role="columnheader">Protocol</th><th scope="col" role="columnheader">Status</th><th scope="col" role="columnheader">Evidence link</th></tr>
        </thead>
        <tbody role="rowgroup">
          {[...protocols].map((protocol) => {
            const { label, url } = sleeveProtocols[protocol];
            const record = tests[protocol] ?? {};
            const evidence = evidenceUrl(record.evidence);
            const invalid = Boolean(record.evidence?.trim() && !evidence);
            const errorId = `${id}-${protocol}-error`;
            const request = calledFor.filter((rule) => rule.protocols?.includes(protocol)).map(({ label }) => label).join(", ");
            return (
              <tr key={protocol} role="row">
                <th scope="row" role="rowheader"><a href={url}>{label}</a>{request && <small>Called for · {request}</small>}</th>
                <td role="cell">
                  {readOnly ? <span className="status-tag">{record.status ? sleeveTestStatuses[record.status] : "Not tracked"}</span> : (
                    <label>
                      <span className="sleeve-column-label">Status</span>
                      <select aria-label="Status" value={record.status ?? ""} onChange={(event) => {
                        const value = event.currentTarget.value;
                        update(protocol, { ...record, status: isSleeveTestStatus(value) ? value : undefined });
                      }}>
                        <option value="">Not tracked</option>
                        {Object.entries(sleeveTestStatuses).map(([value, name]) => <option value={value} key={value}>{name}</option>)}
                      </select>
                    </label>
                  )}
                </td>
                <td role="cell">
                  {!readOnly && <>
                    <label>
                      <span className="sleeve-column-label">Evidence link</span>
                      <input type="url" aria-label="Evidence link" value={record.evidence ?? ""} aria-invalid={invalid}
                        aria-describedby={invalid ? errorId : undefined}
                        onChange={(event) => update(protocol, { ...record, evidence: event.currentTarget.value })} />
                    </label>
                    {invalid && <small id={errorId}>Use a full HTTP or HTTPS URL.</small>}
                  </>}
                  {evidence && <small><a href={evidence} target="_blank" rel="noreferrer">Open evidence for {protocol}</a></small>}
                  {readOnly && !evidence && "—"}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
