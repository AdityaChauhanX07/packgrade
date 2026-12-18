"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Alternatives } from "../lib/alternatives";
import type { GradeReport } from "../lib/engine/grade";
import { quantityLabel } from "../lib/units";
import { comparisonPath } from "../lib/compare";
import { GradeBadge, grams, percent } from "./grade-display";

const explanations = {
  "no-match": "No products checked had a comparable size and a sufficiently higher grade estimate.",
  "no-category": "Open Food Facts does not list a specific category for this product.",
  "no-size": "This product needs a listed weight or volume before PackGrade can compare it to similar sizes.",
  "no-grade": "There is no packaging grade to compare against for this product.",
  "high-score": "This pack is already above 95%. An alternative needs to score at least five percentage points higher.",
} as const;

const points = new Intl.NumberFormat("en", { maximumFractionDigits: 1 });

export function AlternativePacks({ code, confidence }: { code: string; confidence: GradeReport["confidence"]["level"] }) {
  const active = useRef<AbortController | null>(null);
  const [loading, setLoading] = useState(false);
  const [alternatives, setAlternatives] = useState<Alternatives | null>(null);
  const [error, setError] = useState("");

  useEffect(() => () => active.current?.abort(), []);

  async function find() {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setLoading(true);
    setError("");

    try {
      const response = await fetch(`/api/alternatives?code=${encodeURIComponent(code)}`, { signal: controller.signal });
      const body = await response.json();
      if (!response.ok) {
        setError(body.message ?? "Could not check alternatives. Try again.");
      } else {
        setAlternatives(body as Alternatives);
      }
    } catch {
      if (!controller.signal.aborted) setError("Could not check alternatives. Try again.");
    } finally {
      active.current = null;
      setLoading(false);
    }
  }

  return (
    <section className="report-section" aria-labelledby="alternatives-heading">
      <h2 id="alternatives-heading">Better-packaged alternatives</h2>
      {(confidence === "low" || (alternatives?.state === "matches" && alternatives.confidence === "low")) && (
        <p className="tool-intro confidence-warning">The original pack has low-confidence data. Verify its parts before acting on the comparison.</p>
      )}
      {!alternatives && (
        <>
          <p className="tool-intro">Look for comparable pack sizes in the same category with a higher estimated recyclable share.</p>
          <div className="tool-actions">
            <button className="tool-button secondary" type="button" disabled={loading} onClick={find}>Find alternatives</button>
          </div>
        </>
      )}
      {loading && <p role="status">Checking similar packs on Open Food Facts…</p>}
      {error && <p role="alert" className="barcode-error">{error}</p>}
      {alternatives?.state === "matches" ? (
        <>
          <p className="tool-intro">
            Category {alternatives.category.replace(/^en:/, "").replaceAll("-", " ")}.
            Estimates use Open Food Facts search records. Open a report to see the current barcode record.
          </p>
          <ul className="search-matches">
            {alternatives.matches.map((match) => (
              <li key={match.code}>
                <div className="search-match-name">
                  <Link href={`/p/${match.code}`} prefetch={false}>{match.name}</Link>
                  <span>{quantityLabel(match.quantity)} · {grams(match.nonRecyclableGrams)} non-recyclable per pack</span>
                </div>
                <div className="search-match-grade">
                  <GradeBadge grade={match.grade} />
                  <span>
                    {percent(match.score)} recyclable<br />
                    <small>+{points.format(match.gain)} points · {match.confidence} confidence</small>
                  </span>
                </div>
                <Link href={comparisonPath([code, match.code])} prefetch={false} aria-label={`Compare with ${match.name} (${match.code})`}>
                  Compare packs
                </Link>
              </li>
            ))}
          </ul>
        </>
      ) : alternatives && <p className="tool-intro" role="status">{explanations[alternatives.state]}</p>}
    </section>
  );
}
