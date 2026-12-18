import { gradeBands, type Grade } from "../lib/engine/grade";

const decimal = new Intl.NumberFormat("en", { maximumFractionDigits: 1 });
const weight = new Intl.NumberFormat("en", { maximumFractionDigits: 2 });

export function percent(value: number) {
  return `${decimal.format(value)}%`;
}

export function grams(value: number) {
  return `${weight.format(value)} g`;
}

export function GradeBadge({ grade }: { grade: Grade }) {
  return <span className="grade-badge" data-grade={grade} aria-label={`Grade ${grade}`}>{grade}</span>;
}

export function GradeLadder({ grade }: { grade: Grade }) {
  return (
    <figure className="grade-ladder">
      <figcaption>Recyclability grade</figcaption>
      <ol aria-label={`Grade scale, current grade ${grade}`}>
        {gradeBands.map(({ grade: band, minimum }) => (
          <li key={band} data-grade={band} aria-current={grade === band ? "true" : undefined}>
            <span className="grade-bar">{band}</span>
            <span className="grade-threshold">{minimum ? `≥ ${minimum}%` : "< 50%"}</span>
            {grade === band && <span className="grade-marker">This pack</span>}
          </li>
        ))}
      </ol>
    </figure>
  );
}
