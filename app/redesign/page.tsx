import type { Metadata } from "next";
import { SharedRedesign } from "../../components/shared-redesign";
import { SiteHeader } from "../../components/site-header";

export const metadata: Metadata = {
  title: "Shared redesign | PackGrade",
  robots: { index: false, follow: true },
};

export default function RedesignPage() {
  return (
    <main className="spec-sheet">
      <SiteHeader />
      <SharedRedesign />
    </main>
  );
}
