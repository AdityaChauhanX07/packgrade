import { useId } from "react";
import type { Material } from "../lib/engine/materials";
import {
  isSleeveBottleSize, recyClassSleeveGuidance, recyClassSortingGuidance, sleeveBottleSizes,
  sleeveCoverage, sleeveFloatGuidance, sleeveSortingGuidance, sleeveSources, trackedSleeveProtocols, type SleeveDetails,
} from "../lib/sleeve-guidance";
import { evidenceUrl, sleeveProtocols, sleeveTestStatuses } from "../lib/sleeve-tests";
import { SleeveTestTracker } from "./sleeve-test-tracker";

type Props = {
  details: SleeveDetails;
  material: Material;
  onChange: (details: SleeveDetails) => void;
  readOnly?: boolean;
};

export function SleeveCheck({ details, material, onChange, readOnly }: Props) {
  const id = useId();
  const invalidAprCoverage = details.coverage !== undefined && sleeveCoverage(details.coverage) === undefined;
  const invalidRecyClassCoverage = details.recyClassCoverage !== undefined && sleeveCoverage(details.recyClassCoverage) === undefined;

  const apr = sleeveSortingGuidance(details, material);
  const recyClass = recyClassSortingGuidance(details);
  const float = sleeveFloatGuidance(details.floatResult);
  const recorded = Object.keys(details.tests ?? {}).length;
  const entered = [!!details.bottleSize, !!details.floatResult, sleeveCoverage(details.coverage) !== undefined,
    sleeveCoverage(details.recyClassCoverage) !== undefined].filter(Boolean).length;

  if (readOnly) {
    const checks = [
      { label: "Bottle body volume", value: details.bottleSize ? sleeveBottleSizes[details.bottleSize] : "To enter" },
      { label: "Float test in water", value: details.floatResult === "floats" ? "Floats" : details.floatResult === "sinks" ? "Sinks" : "To enter", note: float.text },
      { label: "APR sleeve coverage", value: details.coverage === undefined ? "To enter" : `${details.coverage}%`, note: apr.text },
      { label: "RecyClass non-PET coverage", value: details.recyClassCoverage === undefined ? "To enter" : `${details.recyClassCoverage}%`, note: recyClass.text },
    ];
    return (
      <section className="simulator-sleeve" aria-labelledby={`${id}-heading`}>
        <h3 id={`${id}-heading`}>PET bottle sleeve checks</h3>
        <dl className="sleeve-readout">
          {checks.map(({ label, value, note }) => (
            <div key={label}><dt>{label}</dt><dd>{value}{note && <small>{note}</small>}</dd></div>
          ))}
        </dl>
        <p className="tool-intro">{recyClassSleeveGuidance(material, details.floatResult)}</p>
        <h4>Test records{recorded > 0 && ` (${recorded} recorded)`}</h4>
        <ul className="sleeve-review-tests">
          {[...trackedSleeveProtocols(details, material)].map((protocol) => {
            const record = details.tests?.[protocol];
            const evidence = evidenceUrl(record?.evidence);
            return <li key={protocol}>
              <a href={sleeveProtocols[protocol].url}>{sleeveProtocols[protocol].label}</a>
              <span className="status-tag">{record?.status ? sleeveTestStatuses[record.status] : "Not tracked"}</span>
              {evidence && <a href={evidence} target="_blank" rel="noreferrer">Open evidence for {protocol}</a>}
            </li>;
          })}
        </ul>
      </section>
    );
  }

  return (
    <div className="simulator-sleeve" role="group" aria-labelledby={`${id}-heading`}>
      <div className="sleeve-checks-heading">
        <h3 id={`${id}-heading`}>PET bottle sleeve checks</h3>
        <span className="status-tag">{entered} of 4 checks entered</span>
      </div>
      <div className="simulator-sleeve-fields">
        <label>
          Bottle body volume
          <select value={details.bottleSize ?? ""} onChange={(event) => {
            const value = event.target.value;
            onChange({ ...details, bottleSize: isSleeveBottleSize(value) ? value : undefined });
          }}>
            <option value="">Unknown</option>
            {Object.entries(sleeveBottleSizes).map(([value, name]) =>
              (value !== "up-to-550" || details.bottleSize === value) && <option key={value} value={value}>{name}</option>,
            )}
          </select>
        </label>
        <label>
          Float test in water
          <select value={details.floatResult ?? ""} onChange={(event) => {
            const value = event.target.value;
            onChange({ ...details, floatResult: value === "floats" || value === "sinks" ? value : undefined });
          }}>
            <option value="">Not tested</option>
            <option value="floats">Floats</option>
            <option value="sinks">Sinks</option>
          </select>
        </label>
      </div>
      <div className="sleeve-guide-comparison">
        <section aria-labelledby={`${id}-apr`}>
          <div className="sleeve-checks-heading">
            <h4 id={`${id}-apr`}>APR</h4>
            <span className="status-tag" data-outcome={apr.outcome}>{invalidAprCoverage ? "Check value" : apr.outcome}</span>
          </div>
          <label>
            APR sleeve coverage (%)
            <input type="number" min="0" max="100" step="any" value={details.coverage ?? ""}
              aria-invalid={invalidAprCoverage} aria-describedby={`${id}-apr-basis ${id}-apr-coverage`}
              onChange={(event) => onChange({ ...details, coverage: event.target.value || undefined })} />
          </label>
          <small id={`${id}-apr-basis`}>Sleeve area as a share of the bottle’s side wall and shoulder.</small>
          <ul className="method-list" aria-live="polite">
            <li id={`${id}-apr-coverage`}>
              {invalidAprCoverage ? "Enter a coverage percentage from 0 to 100." : apr.text}
            </li>
            <li>{float.text}</li>
          </ul>
          <p className="sleeve-source"><a href={sleeveSources.apr.url}>{sleeveSources.apr.label}</a></p>
        </section>

        <section aria-labelledby={`${id}-recyclass`}>
          <div className="sleeve-checks-heading">
            <h4 id={`${id}-recyclass`}>RecyClass</h4>
            <span className="status-tag" data-outcome={recyClass.outcome}>{invalidRecyClassCoverage ? "Check value" : recyClass.outcome}</span>
          </div>
          <label>
            RecyClass non-PET coverage (%)
            <input type="number" min="0" max="100" step="any" value={details.recyClassCoverage ?? ""}
              aria-invalid={invalidRecyClassCoverage} aria-describedby={`${id}-recyclass-basis ${id}-recyclass-coverage`}
              onChange={(event) => onChange({ ...details, recyClassCoverage: event.target.value || undefined })} />
          </label>
          <small id={`${id}-recyclass-basis`}>Share of the bottle surface covered by non-PET decoration.</small>
          <ul className="method-list" aria-live="polite">
            <li id={`${id}-recyclass-coverage`}>
              {invalidRecyClassCoverage ? "Enter a coverage percentage from 0 to 100." : recyClass.text}
            </li>
            <li>{recyClassSleeveGuidance(material, details.floatResult)}</li>
          </ul>
          <p className="sleeve-source">
            <a href={sleeveSources.recyClass.url}>{sleeveSources.recyClass.label}</a>{" · "}
            <a href={sleeveProtocols["SEP-01"].url}>{sleeveProtocols["SEP-01"].label}</a>
          </p>
        </section>
      </div>
      <SleeveTestTracker details={details} material={material} onChange={onChange} />
    </div>
  );
}
