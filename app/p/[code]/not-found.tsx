import { SiteHeader } from "../../../components/site-header";
import { PackLookupForm } from "../../../components/pack-lookup-form";
import Link from "next/link";

export default function ProductNotFound() {
  return (
    <main className="spec-sheet">
      <SiteHeader showLookup={false} />
      <section className="report-title lookup-state">
        <h1>Product not found</h1>
        <p className="report-note">Check the digits on the pack. If the product is missing, you can <a href="https://world.openfoodfacts.org/contribute">contribute it to Open Food Facts</a>.</p>
        <PackLookupForm />
        <Link className="report-link" href="/#demo-packs">Browse demo packs</Link>
        <Link className="report-link" href="/#saved-heading">Browse dated backup reports</Link>
      </section>
    </main>
  );
}
