import type { CSSProperties } from "react";
import type { GradedPart, GradeReport } from "../lib/engine/grade";
import { grams, percent } from "./grade-display";

export function partWaste(part: GradedPart) {
  return part.grams * (100 - part.share) / 100;
}

export function MassMap({ report, original, selected, onSelect }: {
  report: GradeReport;
  original: GradeReport;
  selected?: number;
  onSelect?: (index: number) => void;
}) {
  const maxMass = Math.max(0, ...report.parts.map(({ grams }) => grams));
  const previous = new Map(original.parts.map((part) => [part.index, part]));
  if (!report.parts.length) return <p>No scored parts to draw.</p>;

  return (
    <figure className="mass-map">
      <figcaption>
        <span className="spec-label">The pack, drawn by mass · {grams(report.totalGrams)}</span>
        <span className="mass-key">
          <span data-fill="recyclable">Recyclable</span>
          <span data-fill="waste">Non-recyclable</span>
          <span data-fill="removed">Removed by this change</span>
        </span>
      </figcaption>
      {report.score !== null && (
        <div className="mass-whole">
          <span><strong>Whole pack</strong> · {percent(report.score)} recyclable</span>
          <div className="mass-whole-track" aria-hidden="true">
            <span style={{ width: `${100 - report.score}%` }} />
          </div>
        </div>
      )}
      <div className="mass-parts">
        {report.parts.map((part) => {
          const old = previous.get(part.index);
          const waste = partWaste(part);
          const removed = old?.grams === part.grams ? Math.max(0, partWaste(old) - waste) : 0;
          const style = {
            "--part-width": `${100 * part.grams / report.totalGrams}%`,
            "--mobile-width": `${100 * part.grams / maxMass}%`,
            "--waste": `${100 - part.share}%`,
            "--removed": `${100 * removed / part.grams}%`,
          } as CSSProperties;
          const Part = onSelect ? "button" : "div";
          return (
            <Part key={part.index} className="mass-part" style={style}
              type={onSelect ? "button" : undefined} onClick={onSelect && (() => onSelect(part.index))}
              aria-pressed={onSelect ? part.index === selected : undefined}
              aria-label={onSelect ? `${part.shapeName}, ${grams(part.grams)}, ${grams(waste)} non-recyclable` : undefined}>
              <span className="mass-part-label"><strong>{part.shape === "cap" ? "Cap" : part.shapeName}</strong> · {grams(part.grams)}</span>
              <span className="mass-part-track" aria-hidden="true">
                <span className="mass-part-waste" />
                {removed > 0 && <span className="mass-part-removed" />}
              </span>
              <span className="mass-part-foot"><strong>{grams(waste)}</strong><span> non-recyclable</span></span>
            </Part>
          );
        })}
      </div>
      <p className="mass-help">Dark fill shows estimated non-recyclable mass.{onSelect && " Select a part to edit it."}</p>
    </figure>
  );
}
