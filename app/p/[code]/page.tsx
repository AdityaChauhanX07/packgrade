import { SiteHeader } from "../../../components/site-header";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PackReport } from "../../../components/pack-report";
import { SnapshotDate } from "../../../components/snapshot-date";
import { comparisonPath } from "../../../lib/compare";
import { parseBarcode } from "../../../lib/off/barcode";
import { isLookupError } from "../../../lib/off/client";
import { lookupPack, type PackLookup } from "../../../lib/pack-lookup";
import { findSample } from "../../../lib/samples";

type Props = { params: Promise<{ code: string }> };

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { code } = await params;
  const sample = findSample(code);
  const barcode = parseBarcode(code);
  const title = sample?.name ?? (barcode ? `Barcode ${barcode}` : undefined);
  return { title: title ? `${title} | PackGrade` : "PackGrade" };
}

export default async function ProductReport({ params }: Props) {
  const { code } = await params;
  const barcode = parseBarcode(code);
  if (!findSample(code) && !barcode) notFound();

  let entry: PackLookup | null;
  try {
    entry = await lookupPack(barcode ?? code);
  } catch (error) {
    if (!isLookupError(error)) throw error;
    return (
      <main className="spec-sheet">
        <SiteHeader />
        <section className="report-title lookup-state">
          <p className="spec-label">Barcode {barcode}</p>
          <h1>Lookup unavailable</h1>
          <p className="report-note">{error.message}</p>
          {(error.retryAfter || error.kind === "unavailable") && <a className="report-link" href={`/p/${barcode}`}>Try again</a>}
          <Link className="report-link" href="/">Look up a different barcode</Link>
        </section>
      </main>
    );
  }

  if (!entry) notFound();

  return (
    <main className="spec-sheet">
      <SiteHeader />
      {entry.source === "snapshot" && (
        <aside className="snapshot-notice" aria-label="Saved product data">
          <strong>Saved Open Food Facts snapshot</strong>
          <p>The live lookup couldn’t complete. This report uses packaging data captured on <SnapshotDate at={entry.capturedAt} />.</p>
        </aside>
      )}
      <PackReport entry={entry} />
      <footer>
        <Link href={comparisonPath([entry.code])} prefetch={false}>Compare this packaging</Link>
        {" · "}
        {entry.source === "demo" ? (
          <>Parts and weights illustrate a sample scenario. Materials and shapes use the <a href="https://world.openfoodfacts.org/">Open Food Facts</a> taxonomy.</>
        ) : (
          <>Product and packaging data from <a href={`https://world.openfoodfacts.org/product/${entry.code}`}>Open Food Facts</a>.</>
        )}
      </footer>
    </main>
  );
}
