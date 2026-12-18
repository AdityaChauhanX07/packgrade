import Link from "next/link";
import { GradeBadge, grams, percent } from "../components/grade-display";
import { PackLookupForm } from "../components/pack-lookup-form";
import { SiteHeader } from "../components/site-header";
import { SnapshotDate } from "../components/snapshot-date";
import { gradePack } from "../lib/engine/grade";
import { savedReports } from "../lib/product-snapshots";
import { samples } from "../lib/samples";

export default function Home() {
  return (
    <main className="spec-sheet">
      <SiteHeader current="home" showLookup={false} />
      <div className="intro home-intro">
        <section>
          <p className="spec-label">Design-for-recycling estimates for food packaging</p>
          <h1>What makes a pack hard to recycle?</h1>
          <p>PackGrade estimates how much of a food pack can be recycled by design and shows where a change in material could help.</p>
          <PackLookupForm />
        </section>
        <aside className="home-modes" aria-label="PackGrade workflows">
          <Link href="/p/demo-water">
            <h2>Single pack <span aria-hidden>↗</span></h2>
            <p>See the grade, find what holds it back, and try a material swap.</p>
          </Link>
          <Link href="/audit">
            <h2>Catalogue <span aria-hidden>↗</span></h2>
            <p>Audit up to 50 packs and estimate what your changes could save each year.</p>
          </Link>
        </aside>
      </div>

      <section id="demo-packs" className="report-section" aria-labelledby="demo-heading">
        <h2 id="demo-heading">Demo packs</h2>
        <p className="tool-intro">Illustrative packaging reports. Open Sparkling water to try the sleeve swap.</p>
        <ul className="demo-list">
          {samples.map((sample) => {
            const { grade, score, totalGrams, recyclableGrams } = gradePack(sample);
            return (
              <li key={sample.code}>
                <Link href={`/p/${sample.code}`}>
                  {grade && <GradeBadge grade={grade} />}
                  <strong>{sample.name}{sample.code === "demo-water" && <small>Sleeve swap demo</small>}</strong>
                  <span className="demo-quantity">{sample.quantity}</span>
                  {score !== null && <span className="demo-share">{percent(score)} recyclable</span>}
                  <span className="demo-waste">{grams(Math.max(0, totalGrams - recyclableGrams))} <small>non-recyclable</small></span>
                  <span aria-hidden>↗</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="report-section" aria-labelledby="saved-heading">
        <h2 id="saved-heading">Saved product reports</h2>
        <p className="tool-intro">These barcodes can open from dated backups if the live lookup is unavailable.</p>
        <ul className="saved-reports">
          {savedReports.map(({ code, name, capturedAt }) => (
            <li key={code}>
              <Link href={`/p/${code}`} prefetch={false}>{name}</Link>
              <span>Backup captured <SnapshotDate at={capturedAt} /></span>
            </li>
          ))}
        </ul>
      </section>
      <footer>Packaging taxonomies by <a href="https://world.openfoodfacts.org/">Open Food Facts</a>.</footer>
    </main>
  );
}
