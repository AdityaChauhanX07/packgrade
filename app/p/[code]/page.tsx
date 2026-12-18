import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PackReport } from "../../../components/pack-report";
import { findSample, samples } from "../../../lib/samples";

type Props = { params: Promise<{ code: string }> };

export function generateStaticParams() {
  return samples.map(({ code }) => ({ code }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const sample = findSample((await params).code);
  return { title: sample ? `${sample.name} | PackGrade` : "PackGrade" };
}

export default async function SampleReport({ params }: Props) {
  const sample = findSample((await params).code);
  if (!sample) notFound();

  return (
    <main className="spec-sheet">
      <header className="masthead">
        <Link className="wordmark" href="/">PackGrade</Link>
        <Link href="/#demo-packs">All demo packs</Link>
      </header>
      <PackReport pack={sample} name={sample.name} quantity={sample.quantity} />
      <footer>
        Parts and weights illustrate a sample scenario. Materials and shapes use the <a href="https://world.openfoodfacts.org/">Open Food Facts</a> taxonomy.
      </footer>
    </main>
  );
}
