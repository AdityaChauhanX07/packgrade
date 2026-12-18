import { readFile } from "node:fs/promises";
import { expect, test, type Locator, type Page } from "@playwright/test";

async function tabTo(page: Page, target: Locator) {
  for (let count = 0; count < 20; count++) {
    await page.keyboard.press("Tab");
    if (await target.evaluate((element) => element === document.activeElement)) {
      expect(await target.evaluate((element) => element.matches(":focus-visible"))).toBe(true);
      return;
    }
  }
  throw new Error("Expected to reach the control by tabbing");
}

test("grades five captured retail products through the barcode API", async ({ request }) => {
  for (const [code, name, grade] of [
    ["3017620422003", "Nutella", "E"],
    ["5449000000996", "Coca-Cola Original", "A"],
    ["5000112548167", "Coca-Cola Light", "B"],
    ["7622210449283", "Prince", "E"],
    ["8000500037560", "bueno", "E"],
  ]) {
    const response = await request.get(`/api/product/${code}`);
    expect(response.ok(), code).toBe(true);
    expect(await response.json()).toMatchObject({
      product: { code, name, source: "open-food-facts" }, report: { grade },
    });
  }
});

test("supports keyboard lookup and applies then resets a packaging fix on mobile", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  const water = page.locator(".demo-list a").filter({ hasText: "Sparkling water" });
  await expect(water).toBeVisible();
  const metrics = await water.locator(".demo-quantity, .demo-share, .demo-waste").evaluateAll((labels) =>
    labels.map((label) => {
      const { top, bottom } = label.getBoundingClientRect();
      return { top, bottom };
    }),
  );
  expect(metrics).toHaveLength(3);
  expect(metrics[0].bottom).toBeLessThanOrEqual(metrics[1].top);
  expect(metrics[1].bottom).toBeLessThanOrEqual(metrics[2].top);

  const barcode = page.getByRole("textbox", { name: "Barcode or product name" });
  await tabTo(page, barcode);
  await page.keyboard.type("123");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("Enter a barcode with 6 to 14 digits.");
  await expect(barcode).toHaveAttribute("aria-invalid", "true");
  await barcode.fill("3017620422003");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Nutella", exact: true })).toBeVisible();
  await expect(page.locator(".pack-details")).toContainText("400 g ℮");
  await expect(page.getByText("Estimated weight · 30 g per part")).toBeVisible();
  await expect(page.locator('.simulator-part[data-unspecified="true"]').first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Preview suggested fixes" })).toBeVisible();
  await expect(page.getByText("The original pack has low-confidence data.", { exact: false })).toBeVisible();

  await page.goto("/p/demo-water", { waitUntil: "networkidle" });
  const simulator = page.getByRole("region", { name: "Redesign simulator" });
  const sleeve = simulator.getByRole("button", { name: /^Sleeve, 3.5 g/ });
  await tabTo(page, sleeve);
  await page.keyboard.press("Enter");
  await expect(sleeve).toHaveAttribute("aria-pressed", "true");
  await expect(simulator.getByRole("combobox", { name: "Sleeve material" })).toBeVisible();
  const redesign = simulator.locator(".workbench-outcome");
  await expect(redesign).toContainText("No changes yet");
  expect((await redesign.innerText()).match(/78%/g)).toHaveLength(1);
  await tabTo(page, simulator.getByRole("button", { name: "Apply suggested fixes" }));
  await page.keyboard.press("Enter");
  await expect(redesign).toContainText("89.4%");
  await expect(simulator.locator(".original-rule")).toContainText("sets PETG to 0% even though its base score is 10%");
  await page.keyboard.press("Tab");
  await expect(simulator.getByRole("button", { name: "Reset", exact: true })).toBeFocused();
  await page.keyboard.press("Space");
  await expect(redesign).toContainText("78%");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("shares the PET sleeve checks and clears a float result when the film changes", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", { value: undefined });
  });
  await page.goto("/p/demo-water");
  const checks = page.getByRole("group", { name: "PET bottle sleeve checks" });
  const apr = checks.getByRole("row", { name: /^APR sleeve coverage/ });
  const recyClass = checks.getByRole("row", { name: /^RecyClass non-PET coverage/ });
  const coverage = apr.getByRole("spinbutton", { name: "APR sleeve coverage (%)" });
  const recyClassCoverage = recyClass.getByRole("spinbutton", { name: "RecyClass non-PET coverage (%)" });
  const volume = checks.getByRole("combobox", { name: "Bottle body volume" });
  const floatTest = checks.getByRole("combobox", { name: "Float test in water" });
  const share = page.getByRole("button", { name: "Copy redesign link" });
  const downloadReview = page.getByRole("button", { name: "Download review" });

  await recyClassCoverage.fill("101");
  await expect(recyClassCoverage).toHaveAttribute("aria-invalid", "true");
  await share.click();
  await expect(page.getByText("Enter sleeve coverage from 0 to 100% before sharing.")).toBeVisible();
  await downloadReview.click();
  await expect(page.getByText("Enter sleeve coverage from 0 to 100% before downloading the review.")).toBeVisible();
  await recyClassCoverage.fill("52");
  await expect(recyClass).toContainText("Select whether the bottle is above 500 mL");
  await expect(checks).toContainText("lists PETG sleeves as incompatible");
  await coverage.fill("53");
  await volume.selectOption("up-to-500");
  await expect(apr).toContainText("within APR’s 55% preferred limit");
  await expect(recyClass).toContainText("exceeds RecyClass’s 50% guideline");
  await volume.selectOption("over-500-up-to-550");
  await expect(recyClass).toContainText("within RecyClass’s 70% guideline");
  await coverage.fill("65");
  await floatTest.selectOption("floats");
  await page.getByRole("button", { name: "Apply suggested fixes" }).click();
  const confirmation = page.getByRole("dialog");
  await expect(confirmation).toContainText("Change the sleeve from PETG to PP 5?");
  await expect(confirmation).toContainText("Result: Floats");
  await confirmation.getByRole("button", { name: "Keep PETG and its records" }).click();
  await expect(floatTest).toHaveValue("floats");
  await page.getByRole("button", { name: "Apply suggested fixes" }).click();
  await confirmation.getByRole("button", { name: "Switch to PP 5 and clear records" }).click();
  await expect(coverage).toHaveValue("65");
  await expect(recyClassCoverage).toHaveValue("52");
  await expect(floatTest).toHaveValue("");
  await expect(apr).toContainText("SORT-S-01");

  await floatTest.selectOption("sinks");
  await expect(checks).toContainText("PET-CG-02");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await share.click();
  await page.goto(await page.getByRole("textbox", { name: "Redesign link" }).inputValue());
  await expect(page.getByRole("combobox", { name: "Float test in water" })).toHaveCount(0);
  await page.getByRole("button", { name: "Edit a copy" }).click();
  await expect(coverage).toHaveValue("65");
  await expect(recyClassCoverage).toHaveValue("52");
  await expect(volume).toHaveValue("over-500-up-to-550");
  await expect(floatTest).toHaveValue("sinks");
  await expect(apr).toContainText("SORT-S-01");
  await expect(checks).toContainText("PET-CG-02");
  await expect(recyClass).toContainText("within RecyClass’s 70% guideline");
  await expect(checks).toContainText("denser than 1 g/cm³ as incompatible");

  const pending = page.waitForEvent("download");
  await downloadReview.click();
  const download = await pending;
  expect(download.suggestedFilename()).toBe("packgrade-demo-water-redesign-review.html");
  const review = await page.context().newPage();
  await review.setContent(await readFile(await download.path(), "utf8"));
  await expect(review.getByRole("heading", { name: "Sparkling water redesign review" })).toBeVisible();
  await expect(review.getByRole("row", { name: "Redesign B 89.4%" })).toBeVisible();
  await expect(review.getByRole("columnheader", { name: "Confidence" })).toBeVisible();
  await expect(review.getByText(/^Generated on /)).toBeVisible();
  await expect(review.getByRole("link", { name: /\/methodology$/ })).toHaveAttribute("href", /\/methodology$/);
  await expect(review.getByText("65%", { exact: true })).toBeVisible();
  await expect(review.getByText("52%", { exact: true })).toBeVisible();
  await expect(review.getByText("Over 500 mL, up to 550 mL", { exact: true })).toBeVisible();
  await expect(review.getByText("Sinks", { exact: true })).toBeVisible();
  await expect(review.getByText("Coverage is within RecyClass’s 70% guideline.")).toBeVisible();
  for (const [label, href] of [
    ["SORT-S-01 near-infrared sorting", /SORT-S-01-NIR\.pdf$/],
    ["SORT-S-04 colour sorting for clear PET", /SORT-S-04-Color\.pdf$/],
    ["PET-CG-02 compatibility for clear PET", /PET-CG-02_rev8\.pdf$/],
    ["Sorting Evaluation Protocol (PDF)", /SEP-01-V3\.0\.pdf$/],
  ] as const) {
    await expect(review.getByRole("link", { name: label, exact: true })).toHaveAttribute("href", href);
  }
  await review.close();
});

test("tracks sleeve tests and exports their evidence from a shared redesign", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", { value: undefined });
  });
  await page.goto("/p/demo-water");
  const tracker = page.getByRole("region", { name: "Sleeve tests" });
  const floatTest = tracker.getByRole("row", { name: /^PET-S-05 sink or float test/ });
  const status = floatTest.getByRole("combobox", { name: "Status" });
  const evidence = floatTest.getByRole("textbox", { name: "Evidence link" });
  const url = "https://example.org/lab-report?test=float&sample=3";

  await status.selectOption("completed");
  await page.getByRole("combobox", { name: "Float test in water" }).selectOption("sinks");
  await expect(status).toHaveValue("completed");
  await page.getByRole("button", { name: "Apply suggested fixes" }).click();
  await expect(page.getByRole("dialog")).toContainText("PET-S-05");
  await page.getByRole("button", { name: "Switch to PP 5 and clear records" }).click();
  await expect(status).toHaveValue("");
  await status.selectOption("completed");
  await evidence.fill("javascript:alert(1)");
  const share = page.getByRole("button", { name: "Copy redesign link" });
  await share.click();
  await expect(evidence).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByText("Enter a valid HTTP or HTTPS evidence link before sharing.")).toBeVisible();
  await evidence.fill(url);
  await expect(floatTest.getByRole("link", { name: "Open evidence for PET-S-05" })).toHaveAttribute("href", url);
  const sorting = tracker.getByRole("row", { name: /^Sorting Evaluation Protocol/ });
  await sorting.getByRole("combobox", { name: "Status" }).selectOption("in-progress");

  await share.click();
  await page.goto(await page.getByRole("textbox", { name: "Redesign link" }).inputValue());
  await expect(page.getByRole("link", { name: "Open evidence for PET-S-05" })).toHaveAttribute("href", url);
  await page.getByRole("button", { name: "Edit a copy" }).click();
  await expect(tracker).toContainText("2 recorded");
  await expect(status).toHaveValue("completed");
  await expect(evidence).toHaveValue(url);
  await expect(sorting.getByRole("combobox", { name: "Status" })).toHaveValue("in-progress");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download review" }).click();
  const download = await pending;
  const review = await page.context().newPage();
  await review.setContent(await readFile(await download.path(), "utf8"));
  await expect(review.getByRole("heading", { name: "Recorded tests" })).toBeVisible();
  const floatRow = review.getByRole("row", { name: /PET-S-05.*Completed/ });
  await expect(floatRow.getByRole("link", { name: "Evidence for PET-S-05" })).toHaveAttribute("href", url);
  await expect(review.getByRole("row", { name: /Sorting Evaluation Protocol.*In progress/ })).toBeVisible();
  await review.close();
});

test("distinguishes missing packaging, unknown barcodes and upstream outages", async ({ page, request }) => {
  await page.goto("/p/9999999999999");
  await expect(page.getByText("There is no packaging data to grade for this pack.")).toBeVisible();
  await expect(page.locator(".grade-ladder")).toHaveCount(0);

  const missing = await page.goto("/p/98765432109876");
  expect(missing?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Product not found" })).toBeVisible();

  await page.goto("/p/3608580065340");
  await expect(page.getByRole("complementary", { name: "Saved product data" })).toContainText("Saved Open Food Facts snapshot");
  const backup = await request.get("/api/product/3608580065340");
  expect(backup.headers()["cache-control"]).toBe("no-store");
  expect(await backup.json()).toMatchObject({ product: { source: "snapshot" } });

  await page.goto("/p/1234567890123");
  await expect(page.getByRole("heading", { name: "Lookup unavailable" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Try again" })).toBeVisible();
});

test("opens a packaging comparison from two name search results", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("textbox", { name: "Barcode or product name" }).fill("Coca-Cola");
  await page.getByRole("button", { name: "Look up", exact: true }).click();
  for (const name of ["Coca-Cola Original", "Coca-Cola Light"]) {
    await page.getByRole("checkbox", { name: new RegExp(name) }).check();
  }
  await page.getByRole("button", { name: "Compare selected" }).click();
  await expect(page.getByRole("heading", { name: "Packaging comparison" })).toBeVisible();
  const comparison = page.locator(".compare-table thead");
  await expect(comparison).toContainText("Coca-Cola Original");
  await expect(comparison).toContainText("Coca-Cola Light");
  await expect(page.getByText("Pack sizes differ.", { exact: true })).toBeVisible();
  await expect(page.locator(".compare-share-track")).toHaveCount(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
