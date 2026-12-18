import { readFile } from "node:fs/promises";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { createRedesignHash } from "../lib/redesign";
import { findSample } from "../lib/samples";
import type { SleeveTests } from "../lib/sleeve-tests";

async function downloadCsv(page: Page, button: Locator, filename: string) {
  const pending = page.waitForEvent("download");
  await button.click();
  const download = await pending;
  expect(download.suggestedFilename()).toBe(filename);
  return readFile(await download.path(), "utf8");
}

function waterRedesignHash(tests: SleeveTests) {
  const original = findSample("demo-water")!;
  const parts = [...original.parts];
  parts[2] = { ...parts[2], sleeve: { tests } };
  const link = createRedesignHash({ product: original, original, design: { ...original, parts } });
  if (!("hash" in link)) throw new Error(link.error);
  return link.hash;
}

test("imports an audit, reopens saved fixes and exports tracked progress", async ({ page }) => {
  const requests: unknown[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && new URL(request.url()).pathname === "/api/audit") {
      requests.push(request.postDataJSON());
    }
  });

  await page.goto("/audit", { waitUntil: "networkidle" });
  const runAudit = page.getByRole("button", { name: "Run audit", exact: true });
  await runAudit.click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("Enter at least one barcode.");
  expect(requests).toHaveLength(0);

  const pendingFile = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Upload CSV", exact: true }).click();
  await (await pendingFile).setFiles({ name: "catalogue.csv", mimeType: "text/csv",
    buffer: Buffer.from('"barcode","units_per_year"\r\n"demo-yogurt","100000"\r\n"demo-water","0"\r\n') });
  await expect(page.getByText("Loaded 2 barcodes. Run audit to check them.")).toBeVisible();
  await runAudit.click();
  await expect(page.getByText("2 of 2 products checked. 2 graded.", { exact: true })).toBeVisible();
  expect(requests).toEqual([{ codes: ["demo-yogurt"] }, { codes: ["demo-water"] }]);

  const exportAudit = page.getByRole("button", { name: "Export CSV", exact: true });
  const auditCsv = await downloadCsv(page, exportAudit, "packgrade-audit.csv");
  expect(auditCsv).toContain('"demo-water","Sparkling water","graded",0,');
  expect(auditCsv.trimEnd().split("\r\n")).toHaveLength(3);

  await page.getByLabel("Audit name", { exact: true }).fill("Retail catalogue");
  const editor = page.getByRole("region", { name: "What-if packaging fixes" });
  const saveScenario = async (name: string) => {
    await editor.getByLabel("Scenario name", { exact: true }).fill(name);
    await editor.getByRole("button", { name: "Save scenario", exact: true }).click();
    await expect(editor.getByText(`Saved scenario “${name}”.`, { exact: true })).toBeVisible();
  };

  await editor.getByRole("checkbox", { name: "PP pot", exact: true }).check();
  await saveScenario("Pot changes");
  await editor.getByRole("button", { name: "Clear fixes", exact: true }).click();
  await editor.getByRole("checkbox", { name: "PP sleeve", exact: true }).check();
  await saveScenario("Sleeve changes");

  await page.reload({ waitUntil: "networkidle" });
  await page.getByText("Saved audits (1)", { exact: true }).click();
  await page.getByRole("button", { name: "Open Retail catalogue", exact: true }).click();
  await expect(page.getByLabel("Barcode and yearly units")).toHaveValue("demo-yogurt,100000\ndemo-water,0");
  await editor.getByText("Saved scenarios (2)", { exact: true }).click();
  await editor.getByRole("button", { name: "Open scenario Pot changes", exact: true }).click();
  await expect(editor.getByRole("checkbox", { name: "PP pot", exact: true })).toBeChecked();
  await expect(editor.getByRole("checkbox", { name: "PP sleeve", exact: true })).not.toBeChecked();
  await editor.getByText("Compare saved scenarios", { exact: true }).click();
  const fixes = editor.getByRole("region", { name: "Scenario fix differences" });
  await expect(fixes.getByRole("row", { name: /Yogurt/ })).toContainText("PP pot");
  await expect(fixes.getByRole("row", { name: /Sparkling water/ })).toContainText("PP sleeve");

  await editor.getByRole("button", { name: "Track implementation for Pot changes", exact: true }).click();
  await editor.getByRole("combobox", { name: /Implementation status for Yogurt/ }).selectOption("implemented");
  await expect(editor.getByText("1 of 1 products implemented.")).toBeVisible();
  const exportChecklist = editor.getByRole("button", { name: "Export checklist for Pot changes", exact: true });
  const checklist = await downloadCsv(page, exportChecklist, "packgrade-scenario-checklist.csv");
  expect(checklist).toContain('"demo-yogurt","Yogurt","PP pot"');
  expect(checklist.trimEnd()).toMatch(/,"Implemented"$/);
  expect(checklist).not.toContain("demo-water");
  expect(requests).toHaveLength(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("keeps redesign links and their test progress with the matching saved audit rows", async ({ page }) => {
  const hash = waterRedesignHash({
    "PET-S-05": { status: "completed", evidence: "https://example.org/test-result" },
    "SORT-S-01": { status: "in-progress" },
    "SEP-01": { status: "planned" },
  });
  const sharedPath = `/redesign${hash}`;
  const refreshedPath = `/redesign${waterRedesignHash({ "PET-S-05": { status: "completed" }, "SORT-S-01": { status: "completed" } })}`;

  await page.goto("/audit", { waitUntil: "networkidle" });
  await page.getByLabel("Barcode and yearly units").fill("demo-water\ndemo-yogurt");
  await page.getByRole("button", { name: "Run audit", exact: true }).click();
  await expect(page.getByText("2 of 2 products checked. 2 graded.", { exact: true })).toBeVisible();
  await page.getByLabel("Audit name", { exact: true }).fill("Sleeve review");
  await page.getByRole("button", { name: "Save audit", exact: true }).click();

  const results = page.getByRole("region", { name: "Catalogue results table" });
  const water = results.getByRole("row", { name: /Sparkling water/ });
  const saveLink = page.getByRole("button", { name: "Save link", exact: true });
  const url = page.getByRole("textbox", { name: /^Redesign link for/ });
  await results.getByRole("button", { name: "Link redesign for Yogurt" }).click();
  await url.fill("javascript:alert(1)");
  await saveLink.click();
  await expect(page.getByText("Paste a valid PackGrade redesign link.")).toBeVisible();
  await url.fill(sharedPath);
  await saveLink.click();
  await expect(page.getByText("This redesign is for demo-water. Select a link for demo-yogurt.")).toBeVisible();

  await water.getByRole("button", { name: "Link redesign for Sparkling water" }).click();
  await url.fill(`https://preview.example.org${sharedPath}`);
  await saveLink.click();
  await expect(water).toContainText("1 of 3 recorded tests completed");
  await expect(water).toContainText("1 planned · 1 in progress");
  await expect(page.getByText("1 of 2 products have a linked redesign. 1 of 3 recorded tests completed.")).toBeVisible();
  const openLink = water.getByRole("link", { name: "Open redesign for Sparkling water" });
  await expect(openLink).toHaveAttribute("href", sharedPath);

  async function reopenAudit() {
    await page.goto("/audit", { waitUntil: "networkidle" });
    await page.getByText("Saved audits (1)", { exact: true }).click();
    await page.getByRole("button", { name: "Open Sleeve review", exact: true }).click();
  }

  await reopenAudit();
  await expect(water).toContainText("1 of 3 recorded tests completed");
  const exportTests = page.getByRole("button", { name: "Export test checklist", exact: true });
  const checklist = await downloadCsv(page, exportTests, "packgrade-catalogue-test-checklist.csv");
  expect(checklist).toContain('"Completed","No","https://plasticsrecycling.org/wp-content/uploads/2024/07/PET-S-05.pdf","https://example.org/test-result"');
  expect(checklist).toContain('"In progress","Yes"');
  expect(checklist).toContain('"Planned","Yes"');
  expect(checklist).toContain(`"${new URL(sharedPath, page.url()).href}"`);
  expect(checklist).not.toContain("demo-yogurt");
  await openLink.click();
  await expect(page.getByText("Track sleeve tests (3 recorded)")).toBeVisible();
  await reopenAudit();
  await water.getByRole("button", { name: "Change link for Sparkling water" }).click();
  await expect(url).toHaveValue(sharedPath);
  await url.fill(refreshedPath);
  await saveLink.click();
  await expect(water).toContainText("2 of 2 recorded tests completed");
  await expect(openLink).toHaveAttribute("href", refreshedPath);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  await water.getByRole("button", { name: "Change link for Sparkling water" }).click();
  await page.getByRole("button", { name: "Remove link", exact: true }).click();
  await expect(openLink).toHaveCount(0);
  await expect(exportTests).toHaveCount(0);
  await expect(page.getByText("0 of 2 products have a linked redesign.")).toBeVisible();

  await water.getByRole("button", { name: "Link redesign for Sparkling water" }).click();
  await url.fill(sharedPath);
  await saveLink.click();
  await expect(openLink).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Remove Sleeve review", exact: true }).click();
  await expect(openLink).toHaveCount(0);
  expect(await page.evaluate(() => Object.keys(localStorage).some((key) => key.startsWith("packgrade:audit-redesign:")))).toBe(false);
});

test("runs and reopens a 50-barcode catalogue without sending a single large batch", async ({ page }) => {
  await page.clock.install();
  const requests: string[][] = [];
  await page.route("**/api/audit", async (route) => {
    const { codes } = route.request().postDataJSON() as { codes: string[] };
    requests.push(codes);
    await route.fulfill({ json: { code: codes[0], status: "not-found", message: "Barcode not found." } });
  });
  const codes = Array.from({ length: 50 }, (_, index) => String(700000 + index));
  await page.goto("/audit", { waitUntil: "networkidle" });
  const catalogue = page.getByLabel("Barcode and yearly units");
  const run = page.getByRole("button", { name: "Run audit", exact: true });
  await catalogue.fill([...codes, "900000"].join("\n"));
  await run.click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("Enter up to 50 barcodes per audit.");
  expect(requests).toHaveLength(0);

  await catalogue.fill(codes.join("\n"));
  await run.click();
  for (let checked = 1; checked <= codes.length; checked++) {
    await expect(page.getByText(new RegExp(`^${checked} of 50 products checked\\.`))).toBeVisible();
    if (checked < codes.length) await page.clock.fastForward(5_100);
  }
  expect(requests).toEqual(codes.map((code) => [code]));

  await page.getByLabel("Audit name", { exact: true }).fill("Fifty products");
  await page.getByRole("button", { name: "Save audit", exact: true }).click();
  await page.reload({ waitUntil: "networkidle" });
  await page.getByText("Saved audits (1)", { exact: true }).click();
  await page.getByRole("button", { name: "Open Fifty products", exact: true }).click();
  await expect(catalogue).toHaveValue(codes.join("\n"));
  const csv = await downloadCsv(page, page.getByRole("button", { name: "Export CSV", exact: true }), "packgrade-audit.csv");
  expect(csv.trimEnd().split("\r\n")).toHaveLength(51);
  expect(requests).toHaveLength(50);
});

test("can export a stopped audit and resume without rechecking its completed rows", async ({ page }) => {
  await page.clock.install();
  const requests: string[] = [];
  await page.route("**/api/audit", async (route) => {
    const { codes } = route.request().postDataJSON() as { codes: string[] };
    requests.push(codes[0]);
    const row = requests.length === 2 ? { code: codes[0], status: "unavailable", message: "Busy", retryAfter: 60 }
      : { code: codes[0], status: "not-found", message: "Barcode not found." };
    await route.fulfill({ json: row });
  });
  await page.goto("/audit", { waitUntil: "networkidle" });
  await page.getByLabel("Barcode and yearly units").fill("700000\n700001\n700002");
  await page.getByRole("button", { name: "Run audit", exact: true }).click();
  await expect(page.getByText(/^1 of 3 products checked\./)).toBeVisible();
  await page.clock.fastForward(5_100);
  await expect(page.getByText(/Waiting .* seconds before the next live lookup/)).toBeVisible();
  await page.getByRole("button", { name: "Stop audit", exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("Audit stopped. Any completed results are still available.");
  await page.clock.fastForward(61_000);
  const csv = await downloadCsv(page, page.getByRole("button", { name: "Export CSV", exact: true }), "packgrade-audit.csv");
  expect(csv).toContain('"700000"');
  expect(csv.trimEnd().split("\r\n")).toHaveLength(2);
  expect(requests).toEqual(["700000", "700001"]);

  await page.getByLabel("Barcode and yearly units").fill("900000");
  await page.getByRole("button", { name: "Resume audit", exact: true }).click();
  await expect(page.getByText(/^2 of 3 products checked\./)).toBeVisible();
  await page.clock.fastForward(5_100);
  await expect(page.getByText(/^3 of 3 products checked\./)).toBeVisible();
  await expect(page.getByRole("button", { name: "Resume audit", exact: true })).toHaveCount(0);
  expect(requests).toEqual(["700000", "700001", "700001", "700002"]);
});

test("reopens a saved throttled audit and resumes after its recorded cooldown", async ({ page }) => {
  await page.clock.install();
  const requests: string[] = [];
  await page.route("**/api/audit", async (route) => {
    const { codes } = route.request().postDataJSON() as { codes: string[] };
    requests.push(codes[0]);
    const row = requests.length === 2 || requests.length === 3
      ? { code: codes[0], status: "unavailable", message: "Busy", retryAfter: 60 }
      : { code: codes[0], status: "not-found", message: "Barcode not found." };
    await route.fulfill({ json: row });
  });

  await page.goto("/audit", { waitUntil: "networkidle" });
  await page.getByLabel("Barcode and yearly units").fill("700000\n700001\n700002");
  await page.getByRole("button", { name: "Run audit", exact: true }).click();
  await expect(page.getByText(/^1 of 3 products checked\./)).toBeVisible();
  await page.clock.fastForward(5_100);
  await expect(page.getByText(/Waiting .* seconds before the next live lookup/)).toBeVisible();
  await page.clock.fastForward(60_100);
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("Barcode lookups are still busy. Resume the audit when you’re ready.");
  expect(requests).toEqual(["700000", "700001", "700001"]);

  await page.getByLabel("Audit name", { exact: true }).fill("Partial catalogue");
  await page.getByRole("button", { name: "Save audit", exact: true }).click();
  await expect(page.getByText("Saved Partial catalogue in this browser.")).toBeVisible();
  await page.reload({ waitUntil: "networkidle" });
  await page.getByText("Saved audits (1)", { exact: true }).click();
  const saved = page.getByRole("button", { name: "Open Partial catalogue", exact: true });
  await saved.click();
  await expect(page.getByText("1 of 3 products checked. 0 graded.", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Resume audit", exact: true }).click();
  await expect(page.getByText(/Waiting .* seconds before the next live lookup/)).toBeVisible();
  await page.clock.fastForward(20_000);
  expect(requests).toHaveLength(3);
  await page.clock.fastForward(40_100);
  await expect(page.getByText(/^2 of 3 products checked\./)).toBeVisible();
  await page.clock.fastForward(5_100);
  await expect(page.getByText(/^3 of 3 products checked\./)).toBeVisible();
  expect(requests).toEqual(["700000", "700001", "700001", "700001", "700002"]);

  await saved.click();
  await expect(page.getByText("1 of 3 products checked. 0 graded.", { exact: true })).toBeVisible();
  expect(requests).toHaveLength(5);
});
