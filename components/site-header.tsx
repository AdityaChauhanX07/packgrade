import Link from "next/link";

export function SiteHeader({ current }: { current?: "search" | "compare" | "audit" | "methodology" }) {
  return (
    <header className="masthead">
      <Link className="wordmark" href="/">PackGrade</Link>
      <nav className="site-nav" aria-label="Main navigation">
        <Link href="/search" aria-current={current === "search" ? "page" : undefined}>Search</Link>
        <Link href="/compare" aria-current={current === "compare" ? "page" : undefined}>Compare</Link>
        <Link href="/#demo-packs">Demo packs</Link>
        <Link href="/audit" aria-current={current === "audit" ? "page" : undefined}>Audit</Link>
        <Link href="/methodology" aria-current={current === "methodology" ? "page" : undefined}>Methodology</Link>
      </nav>
    </header>
  );
}
