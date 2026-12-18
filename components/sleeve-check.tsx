import { useId } from "react";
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
};

export function SleeveCheck({ details, material, onChange }: Props) {
  const id = useId();
  const invalidAprCoverage = details.coverage !== undefined && sleeveCoverage(details.coverage) === undefined;
  const invalidRecyClassCoverage = details.recyClassCoverage !== undefined && sleeveCoverage(details.recyClassCoverage) === undefined;

  return (
    <div className="simulator-sleeve" role="group" aria-labelledby={`${id}-heading`}>
      <h3 id={`${id}-heading`}>PET bottle sleeve checks</h3>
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
          <h4 id={`${id}-apr`}>APR</h4>
          <label>
            APR sleeve coverage (%)
            <input type="number" min="0" max="100" step="any" value={details.coverage ?? ""}
              aria-invalid={invalidAprCoverage} aria-describedby={`${id}-apr-basis ${id}-apr-coverage`}
              onChange={(event) => onChange({ ...details, coverage: event.target.value || undefined })} />
          </label>
          <small id={`${id}-apr-basis`}>Sleeve area as a share of the bottle’s side wall and shoulder.</small>
          <ul className="method-list" aria-live="polite">
            <li id={`${id}-apr-coverage`}>
              {invalidAprCoverage ? "Enter a coverage percentage from 0 to 100." : sleeveSortingGuidance(details, material).text}
            </li>
            <li>{sleeveFloatGuidance(details.floatResult).text}</li>
          </ul>
          <p className="sleeve-source"><a href={sleeveSources.apr.url}>{sleeveSources.apr.label}</a></p>
        </section>

        <section aria-labelledby={`${id}-recyclass`}>
          <h4 id={`${id}-recyclass`}>RecyClass</h4>
          <label>
            RecyClass non-PET coverage (%)
            <input type="number" min="0" max="100" step="any" value={details.recyClassCoverage ?? ""}
              aria-invalid={invalidRecyClassCoverage} aria-describedby={`${id}-recyclass-basis ${id}-recyclass-coverage`}
              onChange={(event) => onChange({ ...details, recyClassCoverage: event.target.value || undefined })} />
          </label>
          <small id={`${id}-recyclass-basis`}>Share of the bottle surface covered by non-PET decoration.</small>
          <ul className="method-list" aria-live="polite">
            <li id={`${id}-recyclass-coverage`}>
              {invalidRecyClassCoverage ? "Enter a coverage percentage from 0 to 100." : recyClassSortingGuidance(details).text}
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
