import { useId } from "react";
import type { Material } from "../lib/engine/materials";
import { sleeveCoverage, sleeveSortingGuidance, type SleeveDetails } from "../lib/sleeve-guidance";

const floatGuidance = {
  floats: "A floating sleeve can separate from PET flakes. APR also evaluates its film, ink and adhesive.",
  sinks: "APR calls for compatibility testing (PET-CG-02) for sinking film labels.",
};

type Props = {
  details: SleeveDetails;
  material: Material;
  onChange: (details: SleeveDetails) => void;
};

export function SleeveCheck({ details, material, onChange }: Props) {
  const id = useId();
  const invalidCoverage = details.coverage !== undefined && sleeveCoverage(details.coverage) === undefined;

  return (
    <div className="simulator-sleeve" role="group" aria-labelledby={`${id}-heading`}>
      <h3 id={`${id}-heading`}>PET bottle sleeve checks</h3>
      <div className="simulator-sleeve-fields">
        <label>
          Sleeve coverage (%)
          <input type="number" min="0" max="100" step="any" value={details.coverage ?? ""}
            aria-invalid={invalidCoverage} aria-describedby={`${id}-coverage`}
            onChange={(event) => onChange({ ...details, coverage: event.target.value || undefined })} />
        </label>
        <label>
          Bottle body volume
          <select value={details.bottleSize ?? ""} onChange={(event) => {
            const value = event.target.value;
            onChange({ ...details, bottleSize: value === "up-to-550" || value === "over-550" ? value : undefined });
          }}>
            <option value="">Unknown</option>
            <option value="up-to-550">550 mL or less</option>
            <option value="over-550">Over 550 mL</option>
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
      <ul className="method-list" aria-live="polite">
        <li id={`${id}-coverage`}>
          {invalidCoverage ? "Enter a coverage percentage from 0 to 100." : sleeveSortingGuidance(details, material)}
        </li>
        <li>{details.floatResult ? floatGuidance[details.floatResult] : "Float-test the finished sleeve, including ink and any adhesive."}</li>
      </ul>
      <p className="sleeve-source"><a href="https://plasticsrecycling.org/apr-design-hub/apr-design-guide/pet-rigid/#surface-area-coverage">APR PET label guidance</a></p>
    </div>
  );
}
