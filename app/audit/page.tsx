import { SiteHeader } from "../../components/site-header";
import type { Metadata } from "next";
import { CatalogueAudit } from "../../components/catalogue-audit";
import { samples } from "../../lib/samples";

export const metadata: Metadata = { title: "Catalogue audit | PackGrade" };

const demoCatalogue = samples.map(({ code }) => `${code},100000`).join("\n");

export default function AuditPage() {
  return (
    <main className="spec-sheet">
      <SiteHeader current="audit" />
      <div className="report-title lookup-state">
        <h1>Catalogue audit</h1>
        <p className="report-note">Compare packaging across products and estimate the impact of suggested changes.</p>
      </div>
      <CatalogueAudit demoCatalogue={demoCatalogue} />
    </main>
  );
}
