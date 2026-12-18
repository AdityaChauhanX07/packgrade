import Link from "next/link";

export function SiteHeader({ current }: { current?: "audit" | "methodology" }) {
  return (
    <header className="masthead">
      <Link className="wordmark" href="/">PackGrade</Link>
      <nav className="site-nav" aria-label="Main navigation">
        <Link href="/#demo-packs">Demo packs</Link>
        <Link href="/audit" aria-current={current === "audit" ? "page" : undefined}>Audit</Link>
        <Link href="/methodology" aria-current={current === "methodology" ? "page" : undefined}>Methodology</Link>
      </nav>
    </header>
  );
}
