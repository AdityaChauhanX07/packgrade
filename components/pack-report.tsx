import Link from "next/link";
import { planFixes } from "../lib/engine/fixes";
import { quantityLabel } from "../lib/units";
import type { PackLookup } from "../lib/pack-lookup";
import { AlternativePacks } from "./alternative-packs";
import { GradeBadge, percent } from "./grade-display";
import { PackSimulator } from "./pack-simulator";

export function PackReport({ entry }: { entry: PackLookup }) {
  const { pack, name, code, source, brands } = entry;
  const details = [source === "demo" ? "Demo pack" : `Barcode ${code}`, quantityLabel(pack.quantity)].filter(Boolean).join(" · ");
  const { before, after, dropIns, options, advice } = planFixes(pack);
  if (before.grade === null || before.score === null) {
    return (
      <section className="report-title lookup-state">
        <p className="spec-label pack-details">{details}</p>
        <h1>{name}</h1>
        <p className="report-note">There is no packaging data to grade for this pack.</p>
        <Link className="report-link" href={`/search?q=${encodeURIComponent(name)}`}>Search for a similar product</Link>
        {source !== "demo" && <a className="report-link" href={`https://world.openfoodfacts.org/product/${code}`}>Open in Open Food Facts</a>}
      </section>
    );
  }

  const names = new Map(before.parts.map((part) => [part.index, part.shapeName]));
  const redesigns = options.filter(({ kind }) => kind === "redesign");

  return (
    <>
      <PackSimulator key={code} product={{ code, name }} details={details} brands={brands}
        pack={pack} original={before} dropIns={dropIns} />

      <section className="report-section" aria-labelledby="fix-heading">
        <h2 id="fix-heading">What could improve the grade?</h2>
        <div className="drop-in-summary">
          {after ? (
            <>
              <div className="fix-comparison">
                <div className="grade-change">
                  <GradeBadge grade={before.grade} />
                  <span aria-label="changes to">→</span>
                  <GradeBadge grade={after.grade} />
                </div>
                <p>{percent(before.score)} → {percent(after.score)} recyclable by weight{before.confidence.level === "low" && " if the recorded parts are correct"}</p>
              </div>
              <div>
                <h3>Best drop-in changes</h3>
                <ul>
                  {dropIns.map((fix) => <li key={fix.partIndex}>{fix.label}</li>)}
                </ul>
              </div>
            </>
          ) : <p>No drop-in change clears the 0.5 percentage point improvement threshold.</p>}
        </div>
        {advice.length > 0 && (
          <ul className="report-advice">
            {advice.map(({ partIndex, message }) => <li key={partIndex}><strong>{names.get(partIndex)}</strong> · {message}</li>)}
          </ul>
        )}
        {redesigns.length > 0 && (
          <div className="redesigns">
            <h3>Redesign options</h3>
            <ul>
              {redesigns.map((fix) => (
                <li key={`${fix.partIndex}-${fix.label}`}>
                  <span>{fix.label} <small>for {names.get(fix.partIndex)?.toLowerCase()}</small></span>
                  <strong>{fix.grade} · {percent(fix.score)}</strong>
                </li>
              ))}
            </ul>
            <p>Each option is scored on its own at the original weight. Check barrier and sealing requirements before changing materials.</p>
          </div>
        )}
      </section>

      {source === "open-food-facts" && <AlternativePacks key={code} code={code} confidence={before.confidence.level} />}

    </>
  );
}
