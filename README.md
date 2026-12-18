# PackGrade

PackGrade is a design-for-recycling tool for food packaging. Look up a pack by barcode or name, see how each part affects its A–E grade, and test what happens when you swap a material. A catalogue audit turns estimated non-recyclable grams per pack into tonnes per year.

Built for the Rethinking Waste track at Arbiter Hacks V1.

[Live app](https://packgrade-arbiter.vercel.app/) · [Sparkling water demo](https://packgrade-arbiter.vercel.app/p/demo-water) · [Catalogue audit](https://packgrade-arbiter.vercel.app/audit) · [Scoring methodology](https://packgrade-arbiter.vercel.app/methodology)

## Try the sleeve swap

1. Open the [sparkling water demo](https://packgrade-arbiter.vercel.app/p/demo-water) and select **Sleeve** in the Mass Map. The report explains why a PETG sleeve on a PET bottle scores 0% even though PETG has a 10% base material score.
2. Choose **Apply suggested fixes** to swap the PETG sleeve for polypropylene. The simulator keeps the packaging weight the same so you can see the effect of the material change.
3. Open **Sleeve checks and tests** to see what would need testing. Use **Copy redesign link** to share the result or **Download review** to save a printable HTML review.

| Sparkling water demo | Original PETG sleeve | Proposed PP sleeve |
| --- | ---: | ---: |
| Grade | C | B |
| Estimated recyclable share by weight | 78% | 89.4% |
| Estimated non-recyclable mass per pack | 5.4 g | 2.6 g |

For the portfolio view, open the [catalogue audit](https://packgrade-arbiter.vercel.app/audit), then choose **Load demo catalogue** and **Run audit**. Applying every suggested change in the seven-pack demo takes estimated non-recyclable packaging from **6.118 to 3.758 tonnes per year** at the illustrative sales volumes.

The grades and savings are design estimates. The model uses material, shape and weight data, and displays confidence based on the coverage of that data. Local collection and certification follow their own rules and tests. [Model assumptions and guidance comparison](https://packgrade-arbiter.vercel.app/methodology#guidance-check)

## Use PackGrade

### Reports and redesigns

- Enter a 6–14 digit barcode or a product name on the home page. Search grades use the packaging fields in the search index. Open a product report to check its barcode record. The seven illustrative packs work without live Open Food Facts access.
- Change a part’s shape, material, count or weight in the simulator. Estimated weights are labelled. **Compare** accepts up to three packs and shows their sizes alongside the per-pack estimates. **Find alternatives** on a live product report looks for similarly sized packs in related categories with a higher estimated recyclable share and medium or high confidence. [How similar packs are matched](https://packgrade-arbiter.vercel.app/methodology#alternatives-method)
- For sleeves on PET bottles, record bottle volume, the float-test result, APR sleeve coverage and RecyClass non-PET surface coverage. Record test status and evidence in the **Sleeve tests** table. The simulator asks before a material change clears records tied to the previous sleeve.
- A shared redesign opens read-only from the original and proposed pack data stored in its link. Choose **Edit a copy** to continue in the simulator. Copy a new link to share your edits. The printable review includes grades, parts, confidence, and recorded sleeve findings, protocols and evidence.

### Catalogue audits

1. Enter up to 50 barcodes or demo codes, one per line. Add optional yearly units after a comma or tab. CSV imports accept `barcode` and `units_per_year` columns or a previous PackGrade export. Yearly unit counts stay in the browser.
2. Run the audit, then use **Plan fixes** to preview individual swaps and their projected annual effect. Only graded packs with supplied yearly units contribute to annual tonnage. Use **Export CSV** to keep the results. Import barcodes as text in spreadsheets to preserve leading zeroes.
3. Use **Save audit** or **Save scenario** to keep results and selected changes in the current browser. Use **Track implementation** and **Export checklist** to follow up on selected changes. Compare saved scenarios within an audit, or compare two saved audits to see grade changes and separate the effect of yearly units from the effect of packaging.
4. In a saved audit, use **Link redesign** to attach the latest shared redesign to a product. **Export test checklist** includes recorded tests and guidance tests still marked **To review**, with protocol and evidence links where available.

Live audits pace requests and pause when throttling persists. Choose **Resume audit** to continue the same run, or save a partial audit to resume it later in the same browser. Export any completed rows after stopping an audit.

## Local development

Use Node.js 24 (`nvm use` if you use nvm).

```sh
npm ci
npm run dev
```

Open `http://localhost:3000`.

```sh
npm test
npm run typecheck
npm run build
```

Run the browser smoke tests with fixture-backed Open Food Facts responses.

```sh
npx playwright install --only-shell chromium
npm run test:e2e
```

Playwright builds the app and starts it on port 3100. The tests cover barcode and name lookup, snapshot and error states, keyboard navigation, the redesign simulator, comparisons and audit exports.

## Open Food Facts data

Live lookup and search need outbound HTTPS to `world.openfoodfacts.org` and `search.openfoodfacts.org`. The default User-Agent uses the public site as its contact URL. To override it, set `OFF_USER_AGENT` in `.env.local` or the deployment environment to `PackGrade/0.1 (your contact email or public project URL)` and restart the server. Behind a proxy on Node.js 24, set `NODE_USE_ENV_PROXY=1` to use the configured proxy.

Product lookups are paced five seconds apart per server process and honour upstream retry windows. Results are cached for 24 hours and missing barcodes for five minutes. Deployments with multiple processes behind one outbound IP need coordinated caching and rate limiting to enforce an IP-wide limit.

The barcodes listed under **Saved product reports** fall back to dated captures when Open Food Facts is unavailable or rate-limited. The UI labels these backups, and the product API includes `source: "snapshot"` and `capturedAt`. Run `npm run snapshots:refresh` to refresh the checked-in bundle when Open Food Facts is reachable. [Open Food Facts contributors](https://world.openfoodfacts.org/) · [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/)

Run `npm run taxonomy` to regenerate the material, shape and recycling tables from the [pinned Open Food Facts source files](data/off-taxonomies/README.md). The generated tables are checked in so a build does not need to fetch them.

## Deployment and API

PackGrade uses Next.js, React, TypeScript and CSS. Deploy on Vercel or another Next.js host using Node.js 24. To serve a local production build, run `npm ci`, `npm run build` and `npm start`.

- `GET /api/product/<barcode>` returns the pack data, grade report and suggested fixes. It also accepts demo codes such as `demo-water`. An existing product with missing packaging data returns its product details with an empty parts list.
- `POST /api/audit` with one code returns one result. Batches of up to 20 codes stream NDJSON. The browser sends individual lookups for large audits to fit serverless invocation limits and honours any per-row `retryAfter` value.

## License

- PackGrade’s original code uses the MIT License. [License text](LICENSE)
- The bundled Open Food Facts taxonomy sources and generated tables retain their upstream notices. [Taxonomy attribution](data/off-taxonomies/README.md)
- Open Food Facts data in the product snapshots and test fixtures is under the Open Database License. [ODbL](https://opendatacommons.org/licenses/odbl/1-0/) · [Fixture attribution](tests/fixtures/open-food-facts/README.md)
