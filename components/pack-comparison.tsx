import Link from "next/link";
import { SnapshotDate } from "./snapshot-date";
import type { ReactNode } from "react";
import type { planFixes } from "../lib/engine/fixes";
import type { PackLookup } from "../lib/pack-lookup";
import { GradeBadge, grams, percent } from "./grade-display";

export type ComparisonColumn =
  | { code: string; entry: PackLookup; plan: ReturnType<typeof planFixes> }
  | { code: string; message: string };

type Plan = ReturnType<typeof planFixes>;

const measures: { label: string; value: (plan: Plan) => ReactNode }[] = [
  {
    label: "Grade",
    value: ({ before }) => before.grade && before.score !== null && (
      <span className="compare-grade"><GradeBadge grade={before.grade} /> {percent(before.score)} recyclable</span>
    ),
  },
  { label: "Total packaging", value: ({ before }) => grams(before.totalGrams) },
  { label: "Non-recyclable mass", value: ({ before }) => grams(Math.max(0, before.totalGrams - before.recyclableGrams)) },
  { label: "Parts scored", value: ({ before }) => before.parts.length },
  {
    label: "Confidence",
    value: ({ before }) => <span className={before.confidence.level === "low" ? "confidence-warning" : undefined}>
      {before.confidence.level}
    </span>,
  },
  {
    label: "After drop-in changes",
    value: ({ after, dropIns }) => after ? (
      <>
        <span className="compare-grade"><GradeBadge grade={after.grade} /> {percent(after.score)} recyclable</span>
        <small>{dropIns.map(({ label }) => label).join(", ")}</small>
      </>
    ) : "No drop-in suggested",
  },
];

export function PackComparison({ columns }: { columns: readonly ComparisonColumn[] }) {
  return (
    <section className="report-section" aria-labelledby="comparison-heading">
      <h2 id="comparison-heading">Packaging comparison</h2>
      <p className="tool-intro">The weights shown are for one pack. Check the product sizes when comparing mass.</p>
      <div className="parts-table-wrap" role="region" aria-labelledby="comparison-heading" tabIndex={0}>
        <table className="parts-table compare-table" data-columns={columns.length}>
          <thead>
            <tr>
              <th scope="col">Measure</th>
              {columns.map((column) => (
                <th key={column.code} scope="col">
                  {"entry" in column ? <>
                    <Link href={`/p/${column.code}`} prefetch={false}>{column.entry.name}</Link>
                    <small>{[column.entry.pack.quantity, column.code].filter(Boolean).join(" · ")}</small>
                    {column.entry.capturedAt && <small>Snapshot from <SnapshotDate at={column.entry.capturedAt} /></small>}
                    {column.plan.before.grade === null && <small>No packaging data to grade</small>}
                  </> : <>{column.code}<small>{column.message}</small></>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {measures.map(({ label, value }) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                {columns.map((column) => (
                  <td key={column.code}>
                    {"plan" in column && column.plan.before.grade !== null ? value(column.plan) : "—"}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
