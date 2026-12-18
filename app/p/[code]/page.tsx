import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PackReport } from "../../../components/pack-report";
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
        <header className="masthead">
          <Link className="wordmark" href="/">PackGrade</Link>
          <Link href="/#demo-packs">All demo packs</Link>
        </header>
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
      <header className="masthead">
        <Link className="wordmark" href="/">PackGrade</Link>
        <Link href="/#demo-packs">All demo packs</Link>
      </header>
      <PackReport entry={entry} />
      <footer>
        {entry.source === "demo" ? (
          <>Parts and weights illustrate a sample scenario. Materials and shapes use the <a href="https://world.openfoodfacts.org/">Open Food Facts</a> taxonomy.</>
        ) : (
          <>Product and packaging data from <a href={`https://world.openfoodfacts.org/product/${entry.code}`}>Open Food Facts</a>.</>
        )}
      </footer>
    </main>
  );
}
