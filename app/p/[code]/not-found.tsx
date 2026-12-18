import { SiteHeader } from "../../../components/site-header";
import Link from "next/link";

export default function ProductNotFound() {
  return (
    <main className="spec-sheet">
      <SiteHeader />
      <section className="report-title lookup-state">
        <h1>Product not found</h1>
        <p className="report-note">Check the digits on the pack. If the product is missing, you can <a href="https://world.openfoodfacts.org/contribute">contribute it to Open Food Facts</a>.</p>
        <Link className="report-link" href="/">Look up a different barcode</Link>
      </section>
    </main>
  );
}
