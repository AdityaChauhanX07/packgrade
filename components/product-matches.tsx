"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { compareLimit } from "../lib/compare";
import type { SearchMatch } from "../lib/search";
import { GradeBadge, percent } from "./grade-display";

export function ProductMatches({ matches }: { matches: readonly SearchMatch[] }) {
  const [selected, setSelected] = useState<string[]>([]);
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);

  function select(code: string, checked: boolean) {
    setSelected((prior) => {
      if (!checked) return prior.filter((item) => item !== code);
      return prior.length < compareLimit && !prior.includes(code) ? [...prior, code] : prior;
    });
  }

  return (
    <form action="/compare" method="get">
      <div className="tool-actions search-actions">
        <button type="submit" className="tool-button" disabled={selected.length < 2}>Compare selected</button>
        <span role="status">{selected.length} of {compareLimit} selected</span>
      </div>
      <ul className="search-matches">
        {matches.map((match) => {
          const checked = selected.includes(match.code);
          return (
            <li key={match.code}>
              <div className="search-match-name">
                <Link href={`/p/${match.code}`} prefetch={false}>{match.name}</Link>
                <span>{[match.brands, match.quantity, match.code].filter(Boolean).join(" · ")}</span>
              </div>
              <div className="search-match-grade">
                {match.grade && match.score !== null ? (
                  <>
                    <GradeBadge grade={match.grade} />
                    <span>{percent(match.score)} recyclable<br /><small>{match.confidence} confidence</small></span>
                  </>
                ) : <span>No packaging data indexed</span>}
              </div>
              <label className="search-select">
                <input type="checkbox" name="code" value={match.code} checked={checked}
                  disabled={!ready || (!checked && selected.length >= compareLimit)}
                  onChange={(event) => select(match.code, event.currentTarget.checked)} />
                <span>Compare<span className="check-product-name"> {match.name} ({match.code})</span></span>
              </label>
            </li>
          );
        })}
      </ul>
    </form>
  );
}
