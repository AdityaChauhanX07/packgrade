import type { Metadata } from "next";
import Link from "next/link";
import { GradeBadge, grams, percent } from "../../components/grade-display";
import { SiteHeader } from "../../components/site-header";
import { minimumGain, sizeTolerance } from "../../lib/alternatives";
import { confidenceLevels, confidenceWeights, gradeBands, gradePack, shapeAdjustments } from "../../lib/engine/grade";
import { materialClasses, type Material } from "../../lib/engine/materials";
import type { Shape } from "../../lib/engine/shapes";
import { findSample } from "../../lib/samples";
import { estimateWeight, parseQuantity } from "../../lib/engine/weights";
import { GuidanceComparison } from "./guidance-comparison";

export const metadata: Metadata = { title: "Grading methodology | PackGrade" };

const weightExamples: { name: string; shape: Shape; material: Material; quantity?: string }[] = [
  { name: "Plastic bottle", shape: "bottle", material: "pet", quantity: "500 ml" },
  { name: "Glass bottle", shape: "bottle", material: "glass", quantity: "500 ml" },
  { name: "Drink can", shape: "drinkCan", material: "aluminium", quantity: "330 ml" },
  { name: "Plastic pot", shape: "pot", material: "pp", quantity: "125 g" },
  { name: "Beverage carton", shape: "carton", material: "carton", quantity: "1 L" },
  { name: "Wrapper", shape: "flexible", material: "pp", quantity: "150 g" },
  { name: "Plastic cap", shape: "cap", material: "hdpe" },
];

const materialGroups = {
  PET: ["clearPet", "pet", "colouredPet", "opaquePet", "petg"],
  "Other plastics": ["hdpe", "pp", "pe", "ldpe", "ps", "eps", "pvc", "otherPlastic", "compostable"],
  "Mixed or unspecified plastic": ["plastic", "softPlastic", "hardPlastic", "metallised", "composite"],
  "Paper and carton": ["coatedPaper", "carton", "paper", "waxedPaper"],
  Glass: ["glass", "specialGlass"],
  Metal: ["aluminium", "foil", "steel", "metal"],
  Other: ["wood", "textile", "ceramic", "battery", "unknown"],
} satisfies Record<string, Material[]>;

const contents = [
  ["grade-method", "Grade bands"], ["worked-example", "Worked example"], ["materials-heading", "Material scores"],
  ["shapes-heading", "Shape and compatibility"], ["guidance-check", "Guidance comparison"],
  ["weights-heading", "Weights and confidence"], ["changes-heading", "Suggested changes"],
  ["alternatives-method", "Similar packs"], ["sources-heading", "Sources"],
];

export default function MethodologyPage() {
  const sample = findSample("demo-water");
  const example = sample && gradePack(sample);
  return (
    <main className="spec-sheet methodology">
      <SiteHeader current="methodology" />

      <div className="methodology-grid">
      <nav className="methodology-contents" aria-label="On this page">
        <h2 className="spec-label">On this page</h2>
        <ul>{contents.map(([id, title]) => <li key={id}><a href={`#${id}`}>{title}</a></li>)}</ul>
      </nav>
      <article>
      <div className="report-title lookup-state">
        <h1>How PackGrade scores a pack</h1>
        <p className="report-note">A design-for-recycling estimate based on the mass and material of each packaging part.</p>
        <a className="report-link" href="#guidance-check">Compare with RecyClass and APR guidance</a>
      </div>

      <section className="report-section" aria-labelledby="grade-method">
        <h2 id="grade-method">Grade bands</h2>
        <p>
          PackGrade multiplies each part’s recyclable share by its mass, adds those amounts, and divides by total packaging mass.
          A pack’s grade uses its unrounded percentage.
        </p>
        <div className="parts-table-wrap">
          <table className="parts-table">
            <thead><tr><th scope="col">Grade</th><th scope="col">Recyclable share by weight</th><th scope="col">Basis</th></tr></thead>
            <tbody>
              {gradeBands.map(({ grade, minimum }, index) => (
                <tr key={grade}>
                  <th scope="row"><GradeBadge grade={grade} /></th>
                  <td>{index === 0 ? `${minimum}% or more` : minimum ? `${minimum}% to below ${gradeBands[index - 1].minimum}%` : `Below ${gradeBands[index - 1].minimum}%`}</td>
                  <td>{index < 3 ? "EU packaging regulation threshold" : "PackGrade band"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>These grades are PackGrade estimates. They do not certify a pack under EU rules or say what a local collection programme accepts.</p>
      </section>

      {example && example.score !== null && (
        <section className="report-section" aria-labelledby="worked-example">
          <h2 id="worked-example">Worked example · Sparkling water</h2>
          <p>Each part contributes its mass multiplied by its recyclable share.</p>
          <ul className="method-list">
            {example.parts.map((part) => <li key={part.index}>
              {part.shapeName} · {grams(part.grams)} × {percent(part.share)} = {grams(part.grams * part.share / 100)} recyclable
            </li>)}
          </ul>
          <p>{grams(example.recyclableGrams)} of {grams(example.totalGrams)} is recyclable by design. That is {percent(example.score)} (grade {example.grade}), with {grams(example.totalGrams - example.recyclableGrams)} of non-recyclable mass.</p>
          <Link className="report-link" href="/p/demo-water">Open the Sparkling water workbench</Link>
        </section>
      )}

      <section className="report-section" aria-labelledby="materials-heading">
        <h2 id="materials-heading">Material scores</h2>
        <p>The starting shares below are model assumptions. If a specific Open Food Facts material has no explicit rule, PackGrade uses the nearest matching parent in the taxonomy.</p>
        <div className="parts-table-wrap material-scores-wrap">
          <table className="parts-table">
            <thead><tr><th scope="col">Material class</th><th scope="col">Share</th><th scope="col">Reason</th></tr></thead>
            {Object.entries(materialGroups).map(([group, keys]) => (
              <tbody key={group}>
                <tr className="material-group"><th scope="rowgroup" colSpan={3}>{group}</th></tr>
                {keys.map((key) => {
                  const { name, share, reason } = materialClasses[key];
                  return <tr key={key}><th scope="row"><span id={`material-${key}`} className="methodology-rule-anchor">{name}</span></th><td>{percent(share)}</td><td>{reason}</td></tr>;
                })}
              </tbody>
            ))}
          </table>
        </div>
      </section>

      <section className="report-section" aria-labelledby="shapes-heading">
        <h2 id="shapes-heading">Shape and compatibility</h2>
        <ul className="method-list">
          <li id="shape-flexible">Flexible plastics are capped at {percent(shapeAdjustments.flexible.share)}. <small>Illustrative example · Polypropylene film.</small></li>
          <li id="shape-small">Small parts keep {percent(100 * shapeAdjustments.small.factor)} of their material score. <small>Illustrative example · Aluminium coffee capsule.</small></li>
          <li id="shape-thermoform">PET trays, pots, boxes and other thermoforms are capped at {percent(shapeAdjustments.thermoform.share)}. <small>Illustrative example · Clear PET tray.</small></li>
          <li id="shape-carton">Bricks made of paper or unknown material are treated as beverage cartons at {percent(shapeAdjustments.carton.share)}. <small>Illustrative example · Paper brick.</small></li>
          <li id="shape-contamination">PVC or PETG labels and sleeves alongside a PET bottle are scored at {percent(shapeAdjustments.contamination.share)}. <small>Seen in <Link href="/p/demo-water">Sparkling water</Link>.</small></li>
        </ul>
        <h3>Data handling</h3>
        <p>Unknown materials generally score 0%. Gas and no-material entries are excluded from the mass.</p>
      </section>

      <GuidanceComparison />

      <section className="report-section" aria-labelledby="weights-heading">
        <h2 id="weights-heading">Weights and confidence</h2>
        <p>
          We use the specified weight first, then a measured or supplied weight. With no weight provided, we estimate from the
          shape, material and contents. We multiply the weight per part by the count on the pack.
        </p>
        <div className="parts-table-wrap">
          <table className="parts-table">
            <thead><tr><th scope="col">Example</th><th scope="col">Contents</th><th scope="col">Estimated weight per part</th></tr></thead>
            <tbody>
              {weightExamples.map(({ name, shape, material, quantity }) => (
                <tr key={name}>
                  <th scope="row">{name}</th>
                  <td>{quantity ?? "Unspecified"}</td>
                  <td>{grams(estimateWeight(shape, material, parseQuantity(quantity)))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          Confidence weights material coverage at {confidenceWeights.material}%, supplied weight coverage at {confidenceWeights.weight}%,
          and whether the packaging list is marked complete at {confidenceWeights.complete}%. High confidence starts at {percent(100 * confidenceLevels[0].minimum)}
          {" and medium confidence at "}{percent(100 * confidenceLevels[1].minimum)}.
        </p>
      </section>

      <section className="report-section" aria-labelledby="changes-heading">
        <h2 id="changes-heading">Suggested changes and annual impact</h2>
        <p>
          The fix planner regrades the whole pack at its original weight. The headline and catalogue audit apply the best drop-in
          swap for each eligible part together. Redesigns are shown separately. Use the simulator to compare a different shape or weight.
        </p>
        <p>
          Annual estimates multiply non-recyclable grams per pack by yearly units sold and divide by one million to get metric tonnes.
          Only graded products with supplied sales volumes contribute to the totals.
        </p>
      </section>

      <section className="report-section" aria-labelledby="alternatives-method">
        <h2 id="alternatives-method">Similar packs</h2>
        <p>
          PackGrade checks specific Open Food Facts categories and looks for at least two shared tags when several are available.
          A match must use the same size unit and multipack count, be within {sizeTolerance}% of the original size, and score
          at least {minimumGain} percentage points higher with medium or high confidence.
        </p>
      </section>

      <section className="report-section" aria-labelledby="sources-heading">
        <h2 id="sources-heading">Sources</h2>
        <ul className="method-list">
          <li><a href="https://openfoodfacts.github.io/openfoodfacts-server/dev/explain-packaging-data/">Open Food Facts packaging data guide</a></li>
          <li><a href="https://eur-lex.europa.eu/eli/reg/2025/40/oj/eng">Regulation (EU) 2025/40, Annex II</a></li>
          <li><a href="https://recyclass.eu/protocols-guidelines/design-for-recycling-guidelines/packaging/">RecyClass design-for-recycling guidelines</a></li>
          <li><a href="https://plasticsrecycling.org/apr-design-hub/apr-design-guide-overview/">APR Design Guide for Plastics Recyclability</a></li>
        </ul>
      </section>
      </article>
      </div>
    </main>
  );
}
