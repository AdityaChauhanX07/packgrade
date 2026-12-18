"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { planFixes } from "../lib/engine/fixes";
import { readRedesignHash } from "../lib/redesign";
import { PackSimulator } from "./pack-simulator";

export function SharedRedesign() {
  const [hash, setHash] = useState<string>();
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    function readLink() {
      setHash(window.location.hash);
      setEditing(false);
    }

    readLink();
    window.addEventListener("hashchange", readLink);
    return () => window.removeEventListener("hashchange", readLink);
  }, []);

  if (hash === undefined) {
    return <p className="lookup-state" role="status">Opening shared redesign…</p>;
  }

  const saved = readRedesignHash(hash);
  if (!saved) {
    return (
      <section className="report-title lookup-state">
        <h1>Redesign link unavailable</h1>
        <p className="report-note">This link could not be read. Ask for a fresh link or start a redesign from a product report.</p>
        <Link className="report-link" href="/#demo-packs">Browse demo packs</Link>
      </section>
    );
  }

  const { product, original, design } = saved;
  const { before, dropIns } = planFixes(original);
  return (
    <>
      <div className="shared-tools">
        <p className="tool-intro">The link contains the original pack and proposed changes. Scores use the current rules.</p>
        <div className="tool-actions">
          <Link className="tool-button secondary" href={`/p/${product.code}`} prefetch={false}>Open current product report</Link>
          {!editing && <button type="button" className="tool-button" onClick={() => setEditing(true)}>Edit a copy</button>}
        </div>
      </div>
      <PackSimulator key={hash} product={product} details={editing ? "Shared redesign · editing a copy" : "Shared redesign · read-only"}
        pack={original} original={before} dropIns={dropIns} initialDesign={design} readOnly={!editing} />
      <footer>
        {product.code.startsWith("demo-") ? (
          <>Illustrative pack. Materials and shapes use the <a href="https://world.openfoodfacts.org/">Open Food Facts</a> taxonomy.</>
        ) : (
          <>Original product and packaging data from <a href={`https://world.openfoodfacts.org/product/${product.code}`}>Open Food Facts</a>.</>
        )}
      </footer>
    </>
  );
}
