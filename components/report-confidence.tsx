import Link from "next/link";
import type { CSSProperties } from "react";
import { confidenceWeights, type GradeReport } from "../lib/engine/grade";
import { confidenceLabels, percent } from "./grade-display";

export function ReportConfidence({ confidence }: { confidence: GradeReport["confidence"] }) {
  return (
    <div className="report-confidence confidence-breakdown" data-confidence={confidence.level}>
      <strong className="status-tag">{confidenceLabels[confidence.level]}</strong>
      <div className="confidence-bar" aria-hidden="true">
        {Object.entries(confidenceWeights).map(([key, weight], index) => (
          <span key={key} style={{
            flexGrow: weight,
            "--coverage": percent(100 * [confidence.materialCoverage, confidence.weightCoverage, Number(confidence.complete)][index]),
          } as CSSProperties} />
        ))}
      </div>
      <span>Material coverage {percent(100 * confidence.materialCoverage)}</span>
      <span>Supplied weight coverage {percent(100 * confidence.weightCoverage)}</span>
      <span>{confidence.complete ? "Parts list complete" : "Parts list may be incomplete"}</span>
      <Link href="/methodology#weights-heading">Why</Link>
    </div>
  );
}
