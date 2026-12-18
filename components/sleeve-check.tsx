import { useId, type ReactNode } from "react";
import type { Material } from "../lib/engine/materials";
import {
  isSleeveBottleSize, recyClassSleeveGuidance, recyClassSortingGuidance, sleeveBottleSizes,
  sleeveCoverage, sleeveFloatGuidance, sleeveSortingGuidance, sleeveSources, type SleeveDetails,
} from "../lib/sleeve-guidance";
import { sleeveProtocols } from "../lib/sleeve-tests";
import { SleeveTestTracker } from "./sleeve-test-tracker";

type Props = {
  details: SleeveDetails;
  material: Material;
  onChange: (details: SleeveDetails) => void;
  readOnly?: boolean;
};

type CheckRow = {
  key: string;
  label: string;
  guidance: ReactNode;
  entered: ReactNode;
  limit: string;
  status: string;
};

export function SleeveCheck({ details, material, onChange, readOnly }: Props) {
  const id = useId();
  const aprValue = sleeveCoverage(details.coverage);
  const recyClassValue = sleeveCoverage(details.recyClassCoverage);
  const invalidAprCoverage = details.coverage !== undefined && aprValue === undefined;
  const invalidRecyClassCoverage = details.recyClassCoverage !== undefined && recyClassValue === undefined;
  const apr = sleeveSortingGuidance(details, material);
  const recyClass = recyClassSortingGuidance(details);
  const float = sleeveFloatGuidance(details.floatResult);
  const count = [!!details.bottleSize, !!details.floatResult, aprValue !== undefined, recyClassValue !== undefined].filter(Boolean).length;
  const overLimit = [apr, recyClass].filter(({ outcome }) => outcome === "Over limit").length;

  const rows: CheckRow[] = [
    {
      key: "volume", label: "Bottle body volume",
      guidance: "Bottle volume determines the APR and RecyClass coverage limits.",
      entered: readOnly ? (details.bottleSize ? sleeveBottleSizes[details.bottleSize] : "Unknown") : (
        <select id={`${id}-volume`} value={details.bottleSize ?? ""} onChange={(event) => {
          const value = event.currentTarget.value;
          onChange({ ...details, bottleSize: isSleeveBottleSize(value) ? value : undefined });
        }}>
          <option value="">Unknown</option>
          {Object.entries(sleeveBottleSizes).map(([value, name]) =>
            (value !== "up-to-550" || details.bottleSize === value) && <option key={value} value={value}>{name}</option>,
          )}
        </select>
      ),
      limit: "—", status: details.bottleSize ? "Set" : "To enter",
    },
    {
      key: "float", label: "Float test in water",
      guidance: <>{float.text} <a href={sleeveProtocols["PET-S-05"].url}>PET-S-05</a></>,
      entered: readOnly ? (details.floatResult === "floats" ? "Floats" : details.floatResult === "sinks" ? "Sinks" : "Not tested") : (
        <select id={`${id}-float`} value={details.floatResult ?? ""} onChange={(event) => {
          const value = event.currentTarget.value;
          onChange({ ...details, floatResult: value === "floats" || value === "sinks" ? value : undefined });
        }}>
          <option value="">Not tested</option>
          <option value="floats">Floats</option>
          <option value="sinks">Sinks</option>
        </select>
      ),
      limit: "Floats",
      status: details.floatResult === "floats" ? "Within float limit" : details.floatResult === "sinks" ? "Needs compatibility test" : "To enter",
    },
    {
      key: "apr", label: "APR sleeve coverage (%)",
      guidance: <>
        <span id={`${id}-apr-guide`}>{invalidAprCoverage ? "Enter a coverage percentage from 0 to 100." : apr.text}</span>
        <small>Sleeve area as a share of the side wall and shoulder. <a href={sleeveSources.apr.url}>{sleeveSources.apr.label}</a></small>
      </>,
      entered: readOnly ? (aprValue === undefined ? "Unknown" : `${aprValue}%`) : (
        <input id={`${id}-apr`} type="number" min="0" max="100" step="any" value={details.coverage ?? ""}
          aria-invalid={invalidAprCoverage} aria-describedby={`${id}-apr-guide`}
          onChange={(event) => onChange({ ...details, coverage: event.currentTarget.value || undefined })} />
      ),
      limit: apr.limit, status: invalidAprCoverage ? "Check value" : apr.outcome,
    },
    {
      key: "recyclass", label: "RecyClass non-PET coverage (%)",
      guidance: <>
        <span id={`${id}-recyclass-guide`}>{invalidRecyClassCoverage ? "Enter a coverage percentage from 0 to 100." : recyClass.text}</span>
        <small>Share of the bottle surface covered by non-PET decoration. <a href={sleeveSources.recyClass.url}>{sleeveSources.recyClass.label}</a></small>
      </>,
      entered: readOnly ? (recyClassValue === undefined ? "Unknown" : `${recyClassValue}%`) : (
        <input id={`${id}-recyclass`} type="number" min="0" max="100" step="any" value={details.recyClassCoverage ?? ""}
          aria-invalid={invalidRecyClassCoverage} aria-describedby={`${id}-recyclass-guide`}
          onChange={(event) => onChange({ ...details, recyClassCoverage: event.currentTarget.value || undefined })} />
      ),
      limit: recyClass.limit, status: invalidRecyClassCoverage ? "Check value" : recyClass.outcome,
    },
  ];

  return (
    <section className="simulator-sleeve" role="group" aria-labelledby={`${id}-heading`}>
      <div className="sleeve-checks-heading">
        <h3 id={`${id}-heading`}>PET bottle sleeve checks</h3>
        <span className="status-tag">{count} of 4 checks entered{overLimit > 0 && ` · ${overLimit} over limit`}</span>
      </div>
      <table className="sleeve-table check-table" role="table" aria-label="Sleeve measurements and guidance">
        <thead role="rowgroup">
          <tr role="row">{["Check", "What the guidance asks", "Entered", "Limit", "Status"].map((heading) =>
            <th key={heading} scope="col" role="columnheader">{heading}</th>)}</tr>
        </thead>
        <tbody role="rowgroup">
          {rows.map((row) => (
            <tr key={row.key} role="row">
              <th scope="row" role="rowheader">{readOnly ? row.label : <label htmlFor={`${id}-${row.key}`}>{row.label}</label>}</th>
              <td role="cell" className="sleeve-guidance">{row.guidance}</td>
              <td role="cell" className="sleeve-entered"><span className="sleeve-column-label" aria-hidden="true">Entered</span>{row.entered}</td>
              <td role="cell" className="sleeve-limit"><span className="sleeve-column-label" aria-hidden="true">Limit</span>{row.limit}</td>
              <td role="cell" className="sleeve-status"><span className="sleeve-column-label" aria-hidden="true">Status</span>
                <span className="status-tag" data-outcome={row.status} aria-live="polite">{row.status}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="tool-intro sleeve-compatibility">{recyClassSleeveGuidance(material, details.floatResult)}</p>
      <SleeveTestTracker details={details} material={material} onChange={onChange} readOnly={readOnly} />
    </section>
  );
}
