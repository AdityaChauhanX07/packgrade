import { searchQueryLimit } from "../lib/off/search";

export function ProductSearchForm({ query = "" }: { query?: string }) {
  return (
    <form className="barcode-form" action="/search" method="get">
      <label htmlFor="product-name">Product name</label>
      <div className="barcode-controls">
        <input id="product-name" name="q" type="search" defaultValue={query} minLength={2}
          maxLength={searchQueryLimit} required />
        <button type="submit">Search products</button>
      </div>
    </form>
  );
}
