import nutella from "../tests/fixtures/open-food-facts/3017620422003.json" with { type: "json" };
import colaLight from "../tests/fixtures/open-food-facts/5000112548167.json" with { type: "json" };
import cola from "../tests/fixtures/open-food-facts/5449000000996.json" with { type: "json" };
import prince from "../tests/fixtures/open-food-facts/7622210449283.json" with { type: "json" };
import bueno from "../tests/fixtures/open-food-facts/8000500037560.json" with { type: "json" };

const fixtures = [nutella, colaLight, cola, prince, bueno];
const byCode = new Map(fixtures.map((fixture) => [fixture.code, fixture]));
const actualFetch = globalThis.fetch;

// Replace the upstream responses while exercising the real PackGrade routes, cache and grading engine.
globalThis.fetch = async (input, init) => {
  const address = input instanceof Request ? input.url : input;
  if (!URL.canParse(address)) return actualFetch(input, init);
  const url = new URL(address);

  if (url.hostname === "world.openfoodfacts.org" && url.pathname.startsWith("/api/v3/product/")) {
    const code = url.pathname.split("/").at(-1);
    if (code === "3608580065340" || code === "1234567890123") return new Response(null, { status: 503 });
    if (code === "9999999999999") {
      return Response.json({ product: { code, product_name: "Product without packaging", packagings: [] } });
    }
    const fixture = byCode.get(code);
    return fixture ? Response.json(fixture) : Response.json({ status: 0 }, { status: 404 });
  }

  if (url.hostname === "search.openfoodfacts.org" && url.pathname === "/search") {
    const query = url.searchParams.get("q") ?? "";
    const hits = fixtures.map(({ product }) => product).filter(({ product_name }) =>
      product_name.toLowerCase().replaceAll("-", " ").includes(query));
    return Response.json({ hits });
  }

  if (url.hostname === "openfoodfacts.org" || url.hostname.endsWith(".openfoodfacts.org")) {
    throw new Error(`Missing Open Food Facts fixture for ${url.hostname}${url.pathname}`);
  }

  return actualFetch(input, init);
};
