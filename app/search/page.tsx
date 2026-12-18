import type { Metadata } from "next";
import { ProductMatches } from "../../components/product-matches";
import { PackLookupForm } from "../../components/pack-lookup-form";
import { SiteHeader } from "../../components/site-header";
import { isLookupError } from "../../lib/off/request";
import { findProductNames, searchErrorMessage, type SearchMatch } from "../../lib/search";

export const metadata: Metadata = { title: "Product search | PackGrade" };
export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ q?: string | string[] }> };

export default async function SearchPage({ searchParams }: Props) {
  const { q } = await searchParams;
  const query = typeof q === "string" ? q.trim() : "";
  let matches: SearchMatch[] = [];
  let message = "";
  let partial = false;
  if (query) {
    try {
      ({ matches, partial } = await findProductNames(query));
    } catch (error) {
      if (!isLookupError(error)) throw error;
      message = searchErrorMessage(error);
    }
  }

  return (
    <main className="spec-sheet">
      <SiteHeader current="search" showLookup={false} />
      <div className="report-title lookup-state">
        <h1>Find a product</h1>
        <p className="report-note">Search Open Food Facts by name. Select two or three results to compare their packaging.</p>
        <PackLookupForm query={query} />
      </div>

      {query && (
        <section className="report-section" aria-labelledby="search-results-heading">
          <h2 id="search-results-heading">Search results</h2>
          {message ? <p className="tool-intro" role="alert">{message}</p>
            : matches.length ? <>
              <p className="tool-intro">
                {partial ? "The search service returned partial results. " : ""}
                Grades here use the search index. Open a product report for its barcode record.
              </p>
              <ProductMatches key={query} matches={matches} />
            </> : <p className="tool-intro">No products matched “{query}”. Try another name or brand.</p>}
        </section>
      )}
    </main>
  );
}
