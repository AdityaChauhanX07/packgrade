import type { Metadata } from "next";
import Link from "next/link";
import { PackComparison, type ComparisonColumn } from "../../components/pack-comparison";
import { SiteHeader } from "../../components/site-header";
import { compareLimit, comparisonPath, parseComparisonCodes } from "../../lib/compare";
import { planFixes } from "../../lib/engine/fixes";
import { isLookupError } from "../../lib/off/request";
import { lookupPack } from "../../lib/pack-lookup";

export const metadata: Metadata = { title: "Compare packaging | PackGrade" };
export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Props = { searchParams: Promise<{ code?: string | string[] }> };

export default async function ComparePage({ searchParams }: Props) {
  const { code } = await searchParams;
  const selection = parseComparisonCodes(typeof code === "string" ? [code] : code ?? []);
  const columns: ComparisonColumn[] = [];

  if (!selection.error && selection.codes.length >= 2) {
    for (const code of selection.codes) {
      try {
        const entry = await lookupPack(code);
        columns.push(entry ? { code, entry, plan: planFixes(entry.pack) } : { code, message: "Barcode not found." });
      } catch (error) {
        if (!isLookupError(error)) throw error;
        columns.push({ code, message: error.message });
      }
    }
  }

  return (
    <main className="spec-sheet">
      <SiteHeader current="compare" />
      <div className="report-title lookup-state">
        <h1>Compare packaging</h1>
        <p className="report-note">Enter two or three barcodes or <Link href="/search">choose products from search</Link>.</p>
        <form className="compare-form" action="/compare" method="get">
          {Array.from({ length: compareLimit }, (_, index) => (
            <label key={index}>
              Barcode {index + 1}{index === 2 ? " (optional)" : ""}
              <input name="code" type="text" required={index < 2} autoComplete="off" spellCheck={false}
                defaultValue={selection.codes[index] ?? ""} />
            </label>
          ))}
          <div className="tool-actions">
            <button type="submit" className="tool-button">Compare products</button>
            <Link href={comparisonPath(["demo-cola", "demo-water"])} prefetch={false}>Try cola and sparkling water</Link>
          </div>
        </form>
        {selection.error && <p className="report-note barcode-error" role="alert">{selection.error}</p>}
      </div>
      {columns.length > 0 && <PackComparison columns={columns} />}
    </main>
  );
}
