import { planFixes } from "../lib/engine/fixes";
import type { PackLookup } from "../lib/pack-lookup";
import { AlternativePacks } from "./alternative-packs";
import { GradeBadge, GradeLadder, grams, percent } from "./grade-display";
import { PackSimulator } from "./pack-simulator";

const severityOrder = { high: 0, medium: 1, info: 2 } as const;

export function PackReport({ entry }: { entry: PackLookup }) {
  const { pack, name, code, source, brands } = entry;
  const details = [source === "demo" ? "Demo pack" : `Barcode ${code}`, pack.quantity].filter(Boolean).join(" · ");
  const { before, after, dropIns, options, advice } = planFixes(pack);
  if (before.grade === null || before.score === null) {
    return (
      <section className="report-title lookup-state">
        <p className="spec-label">{details}</p>
        <h1>{name}</h1>
        <p className="report-note">There is no packaging data to grade for this pack.</p>
      </section>
    );
  }

  const names = new Map(before.parts.map((part) => [part.index, part.shapeName]));
  const warnings = [...before.warnings].sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);
  const redesigns = options.filter(({ kind }) => kind === "redesign");

  return (
    <>
      <div className="report-summary">
        <div className="report-title">
          <p className="spec-label">{details}</p>
          <h1>{name}</h1>
          {brands && <p className="report-note">{brands}</p>}
          <p className="report-note">Design-for-recycling estimate</p>
          <dl className="report-metrics">
            <div>
              <dt>Recyclable share</dt>
              <dd>{percent(before.score)}</dd>
            </div>
            <div>
              <dt>Non-recyclable mass</dt>
              <dd>{grams(before.totalGrams - before.recyclableGrams)}</dd>
            </div>
            <div>
              <dt>Total packaging</dt>
              <dd>{grams(before.totalGrams)}</dd>
            </div>
          </dl>
        </div>
        <GradeLadder grade={before.grade} />
      </div>

      <div className="report-confidence">
        <strong>{before.confidence.level} confidence</strong>
        <span>{percent(100 * before.confidence.materialCoverage)} of mass with specified materials</span>
        <span>{percent(100 * before.confidence.weightCoverage)} of mass with supplied weights</span>
        <span>{before.confidence.complete ? "Complete parts list" : "Parts list may be incomplete"}</span>
      </div>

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
                <p>{percent(before.score)} → {percent(after.score)} recyclable by weight</p>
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

      {source === "open-food-facts" && <AlternativePacks key={code} code={code} />}

      <section className="report-section" aria-labelledby="parts-heading">
        <h2 id="parts-heading">Packaging parts</h2>
        <div className="parts-table-wrap" role="region" aria-labelledby="parts-heading" tabIndex={0}>
          <table className="parts-table">
            <thead>
              <tr><th scope="col">Part and material</th><th scope="col">Mass</th><th scope="col">Recyclable share</th></tr>
            </thead>
            <tbody>
              {before.parts.map((part) => (
                <tr key={part.index}>
                  <th scope="row">
                    <strong>{part.shapeName}</strong>
                    <span>{part.materialName}</span>
                    <small>{part.reasons.join(" ")}</small>
                  </th>
                  <td>
                    {grams(part.grams)}
                    {part.units > 1 && <small>{part.units} × {grams(part.unitGrams)}</small>}
                    {part.weightSource === "estimated" && <small>Estimated</small>}
                  </td>
                  <td>{percent(part.share)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {warnings.length > 0 && (
        <section className="report-section" aria-labelledby="warnings-heading">
          <h2 id="warnings-heading">Recycling concerns</h2>
          <ul className="report-warnings">
            {warnings.map((warning) => (
              <li key={`${warning.code}-${warning.partIndex ?? "pack"}`}>
                <span data-severity={warning.severity}>{warning.severity}</span>
                <span>
                  {warning.partIndex !== undefined && <strong>{names.get(warning.partIndex)} · </strong>}
                  {warning.message}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <PackSimulator key={code} product={{ code, name }} pack={pack} original={before} dropIns={dropIns} />
    </>
  );
}
