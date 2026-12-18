# PackGrade

PackGrade is a design-for-recycling tool for food packaging. It estimates the recyclable share by weight with packaging data from [Open Food Facts](https://world.openfoodfacts.org/). These estimates are independent of local collection rules and official recyclability certifications.

## Development

Use Node.js 24.

```sh
npm ci
npm run dev
```

Open `http://localhost:3000`. Run `npm test` for unit tests, `npm run typecheck` for TypeScript, and `npm run build` for a production build.

Install Chromium with `npx playwright install --only-shell chromium`, then run `npm run test:e2e` for the browser smoke checks. Playwright builds and starts the production app on port 3100 with Open Food Facts fixtures. The suite covers barcode grades, error and snapshot states, keyboard navigation, search, comparison, and the saved audit and checklist export flow.

## Packaging taxonomies

Run `npm run taxonomy` to regenerate the material, shape and recycling tables from the [pinned Open Food Facts source files](data/off-taxonomies/README.md). The generated tables are checked in so a build does not need to fetch them.

## Demo reports

The home page links to seven illustrative packs. Their reports run without the Open Food Facts API. The engine scores each component by material and shape, aggregates by weight, and recalculates the grade for proposed changes at the same weight. Grades use the model assumptions in the engine and do not certify recycling eligibility.

## Live barcode lookup

PackGrade uses its public site as the contact URL in its Open Food Facts User-Agent. To override this, set `OFF_USER_AGENT` in `.env.local` or the deployment's server environment using the format `PackGrade/0.1 (your contact email or public project URL)` and restart the server. Live lookups need HTTPS access to `world.openfoodfacts.org`. On Node.js 24 behind an outbound proxy, start Node with `NODE_USE_ENV_PROXY=1` so server-side fetch uses the configured proxy.

Enter a 6–14 digit barcode on the home page or call `GET /api/product/<barcode>`. The same endpoint accepts demo codes such as `demo-water`. A product found without packaging data returns its details with an empty parts list and no grade.

The server spaces uncached requests five seconds apart and honours upstream retry windows. It caches products for 24 hours and missing barcodes for five minutes. These limits and caches are per running server process. Use a shared limiter and cache before scaling across processes behind a single outbound IP.

## Simulator and catalogue audit

Every graded report includes a simulator for changing shape, material, count and weight. Suggested drop-ins keep the original effective weights so the comparison isolates material changes.

For sleeves on PET bottles, enter the bottle body volume and the finished sleeve’s float-test result. Record APR sleeve coverage and RecyClass non-PET surface coverage separately to compare their sorting guidance. The measurements are saved in redesign links.

Use **Copy redesign link** in a simulator to share the original pack and the modified parts. The link includes the packaged inputs, so the saved redesign opens without a fresh product lookup.

Open **Track sleeve tests** to set a protocol’s status and add a link to its evidence. Copy a new redesign link after editing to share those records. Changing the sleeve material clears tests recorded for the previous material.

Use **Download review** to save a printable HTML file with the original and redesigned grades and parts. For PET bottle sleeves, the review includes the recorded measurements, both guides’ findings, test statuses, and links to the protocols and evidence.

Open `/audit` and enter one barcode or demo code per line. Add a comma or tab followed by yearly units to estimate annual non-recyclable packaging. The audit checks up to 50 codes in order and exports CSV. Only barcodes are sent to the server. The demo catalogue uses illustrative sales volumes.

The audit page waits at least five seconds between live requests in the same audit and honours any longer delay requested by Open Food Facts. It retries a throttled barcode once and pauses if the limit persists. Choose **Resume audit** to continue from the first unfinished barcode after stopping or reopening a saved partial audit. Saving a partial audit also records any active cooldown. After resuming a saved audit, use **Save audit** to keep the additional results as a new saved audit. You can export the checked rows at any time after stopping.

Use **Upload CSV** to review a file before running it. Use `barcode` and `units_per_year` as column headers, or upload a previous PackGrade export to reuse its barcodes and volumes. Choose **Save audit** to keep the checked rows and volumes in the current browser. Open them from **Saved audits** to see the original results or run the same catalogue again.

In a saved audit, choose **Link redesign** next to a product and paste its PackGrade redesign link. The audit shows the test statuses recorded in that link and totals the completed tests across linked products. Each product has one linked redesign per saved audit in the current browser. Choose **Change link** after updating the test records and copying a new redesign link.

Use **Export test checklist** in a saved audit to download the tests from its linked redesigns, with protocol, evidence and redesign links. Tests flagged by the guidance without a record appear as **To review**. Filter the `outstanding` column to **Yes** for follow-ups. Completed tests and their evidence stay in the export, and a redesign with no test entries still has a link row.

Use **What-if packaging fixes** in an audit’s results to preview individual recommendations. Each selection regrades the pack at its original weights. Annual projections cover graded products with yearly units. Older saved audits let you select the saved group of fixes. Rerun one to choose individual parts.

Choose **Save scenario** to keep a named set of fixes with its audit in this browser. The first scenario also saves the audit if needed. Open that audit, then choose an entry from **Saved scenarios** to restore its selections and projections. Removing an audit also removes its scenarios.

Choose **Track implementation** on a saved scenario to mark each product as **Planned**, **In progress**, or **Implemented**. These statuses are saved for that scenario in the current browser. Use **Export checklist** to download each product’s selected fixes, projected waste, estimated annual savings, and current implementation status. Annual savings are blank when yearly units are missing. Status stays blank in the CSV for untracked products.

Open **Compare saved scenarios** after saving two scenarios with the same audit. The comparison lists fixes unique to each scenario and estimates each outcome with the audit’s original sales volumes. It leaves your current what-if selections in place.

Open **Compare saved audits** after saving at least two. Grades are compared by barcode. The annual waste change uses the packaging and yearly volumes recorded in each audit, for barcodes with a grade and sales volume in both.

Choose **Export comparison CSV** to download one row per barcode with the selected audit names, dates, grades and waste estimates. The matched annual totals and change columns are blank for barcodes outside the annual comparison. When opening the CSV in a spreadsheet, import the barcode column as text to retain leading zeroes.

The grading assumptions and weight examples are available at `/methodology`, along with a [comparison against RecyClass and APR guidance](https://packgrade-arbiter.vercel.app/methodology#guidance-check) for a PET bottle, PP film and a PET tray.

## Deployment

Import the repository into a Next.js host with Node.js 24, or run `npm ci`, `npm run build` and `npm start` on a Node server. Allow HTTPS requests to `world.openfoodfacts.org` and `search.openfoodfacts.org`, and set `OFF_USER_AGENT` if your deployment needs its own contact. The audit page sends one lookup per request to fit serverless invocation limits. `POST /api/audit` still accepts up to 20 codes per batch and streams NDJSON. On serverless hosts, send individual lookups for large live audits and respect any `retryAfter` value on a row.

## Search and compare

Open `/search` to find products by name through the Open Food Facts Search API at `search.openfoodfacts.org`. Grades in search results use the indexed packaging fields. Select two or three matches, or enter their barcodes on `/compare`, to compare live product records. A comparison URL can be shared as-is.

The catalogue audit ranks suggested changes by estimated tonnes of non-recyclable packaging avoided per year. It flags low-confidence estimates and includes the suggested changes in the CSV.

On real product reports, **Find alternatives** checks up to three specific Open Food Facts categories. When several specific tags are available, a candidate must share at least two of them. Matches use the same unit and multipack count, have a size within 25%, and score at least five percentage points higher. Candidates need medium or high confidence. Use **Compare packs** to review their current barcode records.

## Saved product reports

PackGrade first checks Open Food Facts. When the service is unavailable or rate-limited, the three barcodes listed under **Saved product reports** can use the dated captures in `data/product-snapshots.json`. A live not-found response stays a not-found response. Reports, comparisons and audits label saved data, and the product API returns `source: "snapshot"` and `capturedAt` when a backup is used.

Run `npm run snapshots:refresh` when Open Food Facts is reachable. On a proxied cloud machine, prefix the command with `NODE_USE_ENV_PROXY=1`. The refresh replaces the bundle only after all selected records are fetched and checked. It is independent of the build. The captured product records come from [Open Food Facts contributors](https://world.openfoodfacts.org/) under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/).
