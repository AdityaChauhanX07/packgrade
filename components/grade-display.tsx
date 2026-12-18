import { gradeBands, type Grade, type GradeReport } from "../lib/engine/grade";
import { percent } from "../lib/units";

export { grams, percent } from "../lib/units";

export const confidenceLabels = { low: "Low confidence", medium: "Medium confidence", high: "High confidence" } as const;

export function GradeBadge({ grade }: { grade: Grade }) {
  return <span className="grade-badge" data-grade={grade} aria-label={`Grade ${grade}`}>{grade}</span>;
}

type GradeResult = Pick<GradeReport, "grade" | "score">;

export function GradeLadder({ grade, original, revised }: { grade: Grade; original?: GradeResult; revised?: GradeResult }) {
  const changed = revised?.score != null && revised.score !== original?.score;
  const minimum = gradeBands.find((band) => band.grade === grade)?.minimum ?? 0;
  return (
    <figure className="grade-ladder">
      <figcaption>Recyclability grade</figcaption>
      <ol aria-label={`Grade scale, current grade ${grade}`}>
        {gradeBands.map(({ grade: band, minimum }) => (
          <li key={band} data-grade={band} aria-current={grade === band ? "true" : undefined}>
            <span className="grade-threshold">{minimum ? `≥ ${minimum}%` : "< 50%"}</span>
            <span className="grade-bar">{band}</span>
            <span className="grade-markers">
              {original?.grade === band && original.score !== null &&
                <span className="grade-marker grade-marker-original">Original · {percent(original.score)}</span>}
              {changed && revised.grade === band && revised.score !== null &&
                <span className="grade-marker">Redesign · {percent(revised.score)}</span>}
              {!original && grade === band && <span className="grade-marker">This pack</span>}
            </span>
          </li>
        ))}
      </ol>
      {changed && minimum > 0 && original?.score != null && original.score < minimum &&
        <p className="grade-cue">Crossed {percent(minimum)}, the threshold for {grade}.</p>}
    </figure>
  );
}
