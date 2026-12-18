import { readFile } from "node:fs/promises";
import { expect, test, type Locator, type Page } from "@playwright/test";

async function downloadCsv(page: Page, button: Locator, filename: string) {
  const pending = page.waitForEvent("download");
  await button.click();
  const download = await pending;
  expect(download.suggestedFilename()).toBe(filename);
  return readFile(await download.path(), "utf8");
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
