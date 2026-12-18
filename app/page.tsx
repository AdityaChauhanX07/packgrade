import { SiteHeader } from "../components/site-header";
import { SnapshotDate } from "../components/snapshot-date";
import Link from "next/link";
import { BarcodeForm } from "../components/barcode-form";
import { GradeBadge, percent } from "../components/grade-display";
import { gradePack } from "../lib/engine/grade";
import { savedReports } from "../lib/product-snapshots";
import { samples } from "../lib/samples";

export default function Home() {
  return (
    <main className="spec-sheet">
      <SiteHeader />
      <div className="intro">
        <h1>What makes a pack hard to recycle?</h1>
        <p>
          PackGrade estimates how much of a food pack can be recycled by design
          and shows where a change in material could help.
        </p>
        <BarcodeForm />
        <Link className="report-link" href="/search">Search by product name</Link>
        <Link className="report-link" href="/p/demo-water">View the sparkling water report <span aria-hidden>↗</span></Link>
      </div>
      <section id="demo-packs" className="report-section" aria-labelledby="demo-heading">
        <h2 id="demo-heading">Demo packs</h2>
        <ul className="demo-list">
          {samples.map((sample) => {
            const { grade, score } = gradePack(sample);
            return (
              <li key={sample.code}>
                <Link href={`/p/${sample.code}`}>
                  {grade && <GradeBadge grade={grade} />}
                  <strong>{sample.name}</strong>
                  <span className="demo-quantity">{sample.quantity}</span>
                  {score !== null && <span className="demo-share">{percent(score)} recyclable</span>}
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
      <footer>
        Packaging taxonomies by <a href="https://world.openfoodfacts.org/">Open Food Facts</a>.
      </footer>
    </main>
  );
}
