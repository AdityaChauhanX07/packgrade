import type { CSSProperties } from "react";
import type { GradedPart, GradeReport } from "../lib/engine/grade";
import { grams, percent } from "./grade-display";

export function partWaste(part: GradedPart) {
  return part.grams * (100 - part.share) / 100;
}

export function partLabels(parts: readonly GradedPart[]) {
  const names = parts.map((part) => part.shape === "cap" ? "Cap" : part.shapeName);
  const counts = new Map<string, number>();
  for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1);
  const seen = new Map<string, number>();
  return new Map(parts.map(({ index }, position) => {
    const name = names[position];
    const number = (seen.get(name) ?? 0) + 1;
    seen.set(name, number);
    return [index, counts.get(name) === 1 ? name : `${name} ${number}`];
  }));
}

export function MassMap({ report, original, selected, onSelect }: {
  report: GradeReport;
  original: GradeReport;
  selected?: number;
  onSelect?: (index: number) => void;
}) {
  const maxMass = Math.max(0, ...report.parts.map(({ grams }) => grams));
  const previous = new Map(original.parts.map((part) => [part.index, part]));
  const labels = partLabels(report.parts);
  const unspecified = new Set(report.warnings.filter(({ code }) => code === "unspecified").map(({ partIndex }) => partIndex));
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
        {report.parts.map((part, position) => {
          const old = previous.get(part.index);
          const waste = partWaste(part);
          const removed = old?.grams === part.grams ? Math.max(0, partWaste(old) - waste) : 0;
          const shareOfPack = 100 * part.grams / report.totalGrams;
          const style = {
            "--part-width": `${shareOfPack}%`,
            "--mobile-width": `${100 * part.grams / maxMass}%`,
            "--waste": `${100 - part.share}%`,
            "--removed": `${100 * removed / part.grams}%`,
          } as CSSProperties;
          const label = labels.get(part.index);
          const Part = onSelect ? "button" : "div";
          return (
            <Part key={part.index} className="mass-part" style={style}
              type={onSelect ? "button" : undefined} onClick={onSelect && (() => onSelect(part.index))}
              data-unspecified={unspecified.has(part.index)} aria-pressed={onSelect ? part.index === selected : undefined}
              aria-label={onSelect ? `${label}, ${grams(part.grams)}, ${grams(waste)} non-recyclable` : undefined}>
              <span className="mass-part-label"><strong>{label}</strong> · {grams(part.grams)}</span>
              <span className="mass-part-track" aria-hidden="true">
                {shareOfPack >= 4 && <span className="mass-index">{position + 1}</span>}
                <span className="mass-part-waste" />
                {removed > 0 && <span className="mass-part-removed" />}
              </span>
              <span className="mass-part-foot">{grams(waste)}</span>
            </Part>
          );
        })}
      </div>
      <div className="mass-ledger" aria-label="Mass map part values">
        {report.parts.map((part, position) => (
          <div key={part.index} data-selected={selected === part.index} data-unspecified={unspecified.has(part.index)}>
            <strong><span className="mass-index-label">{position + 1}</span> {labels.get(part.index)}</strong>
            <small>{grams(part.grams)} total · {grams(partWaste(part))} waste</small>
          </div>
        ))}
      </div>
      {onSelect && <p className="mass-help">Select a part to edit it.</p>}
    </figure>
  );
}
