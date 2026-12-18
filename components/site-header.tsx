import Link from "next/link";
import { PackLookupForm } from "./pack-lookup-form";

export function SiteHeader({ current, showLookup = true }: {
  current?: "home" | "search" | "compare" | "audit" | "methodology";
  showLookup?: boolean;
}) {
  const catalogue = current === "audit";
  return (
    <header className="masthead">
      <Link className="wordmark" href="/">PackGrade</Link>
      <nav className="mode-nav" aria-label="Workspace">
        <Link href="/" data-active={!catalogue} aria-current={current === "home" ? "page" : undefined}>Single pack</Link>
        <Link href="/audit" data-active={catalogue} aria-current={catalogue ? "page" : undefined}>Catalogue</Link>
      </nav>
      {showLookup && !catalogue && <PackLookupForm compact />}
      <nav className="site-nav" aria-label="Main navigation">
        {catalogue ? <>
          <Link href="/audit#saved-audits">Audits</Link>
          <Link href="/audit#compare-audits">Compare audits</Link>
        </> : <Link href="/compare" aria-current={current === "compare" ? "page" : undefined}>Compare</Link>}
        <Link href="/methodology" aria-current={current === "methodology" ? "page" : undefined}>How grades work</Link>
      </nav>
    </header>
  );
}
