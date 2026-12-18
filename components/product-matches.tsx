"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { compareLimit } from "../lib/compare";
import { quantityLabel } from "../lib/units";
import type { SearchMatch } from "../lib/search";
import { GradeBadge, percent } from "./grade-display";

export function ProductMatches({ matches }: { matches: readonly SearchMatch[] }) {
  const [selected, setSelected] = useState<string[]>([]);
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const graded = matches.filter((match) => match.grade !== null);
  const ungraded = matches.filter((match) => match.grade === null);

  function select(code: string, checked: boolean) {
    setSelected((prior) => {
      if (!checked) return prior.filter((item) => item !== code);
      return prior.length < compareLimit && !prior.includes(code) ? [...prior, code] : prior;
    });
  }

  return (
    <form className="search-results-grid" action="/compare" method="get">
      <div>
        {graded.length > 0 && <>
          <h3>{graded.length} graded</h3>
          <ul className="search-matches">
            {graded.map((match) => {
              const checked = selected.includes(match.code);
              return (
                <li key={match.code}>
                  <div className="search-match-name">
                    <Link href={`/p/${match.code}`} prefetch={false}>{match.name}</Link>
                    <span>{[match.brands, quantityLabel(match.quantity), match.code].filter(Boolean).join(" · ")}</span>
                  </div>
                  <div className="search-match-grade">
                    {match.grade && match.score !== null && <>
                      <GradeBadge grade={match.grade} />
                      <span>{percent(match.score)} recyclable<br /><small>{match.confidence} confidence</small></span>
                    </>}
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
        </>}
        {ungraded.length > 0 && <section className="ungraded-matches">
          <h3>{ungraded.length} without packaging data</h3>
          <p className="tool-intro">Open a product report to check its barcode record.</p>
          <ul className="search-matches">
            {ungraded.map(({ code, name, quantity }) => <li key={code}>
              <div className="search-match-name">
                <Link href={`/p/${code}`} prefetch={false}>{name}</Link>
                <span>{[quantityLabel(quantity), code].filter(Boolean).join(" · ")}</span>
              </div>
              <span className="status-tag no-drop-in">No packaging data</span>
            </li>)}
          </ul>
        </section>}
      </div>
      {graded.length > 0 && (
        <aside className="compare-selection" aria-label="Compare selection">
          <p className="spec-label" role="status">Compare · {selected.length} of {compareLimit} selected</p>
          {selected.length ? <ul>
            {selected.map((code) => {
              const match = graded.find((item) => item.code === code);
              return <li key={code}>{match?.grade && <GradeBadge grade={match.grade} />} {match?.name}</li>;
            })}
          </ul> : <p className="tool-intro">Choose two or three packs.</p>}
          <div className="tool-actions search-actions">
            <button type="submit" className="tool-button" disabled={selected.length < 2}>Compare selected</button>
            {selected.length > 0 && <button type="button" className="tool-button secondary" onClick={() => setSelected([])}>Clear</button>}
          </div>
        </aside>
      )}
    </form>
  );
}
