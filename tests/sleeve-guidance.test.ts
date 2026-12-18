import { expect, it } from "vitest";
import { recyClassSortingGuidance, sleeveSortingGuidance } from "../lib/sleeve-guidance";

it.each([
  [55, "up-to-550", "within APR’s 55% preferred limit"],
  [55.1, "up-to-550", "SORT-S-01"],
  [55.1, "over-500-up-to-550", "SORT-S-01"],
  [75, "over-550", "within APR’s 75% preferred limit"],
  [75.1, "over-550", "SORT-S-01"],
  [55, undefined, "within APR’s preferred limit for either bottle size"],
  [65, undefined, "Select the bottle body volume"],
  [76, undefined, "SORT-S-01"],
] as const)("checks APR sorting at %s%% and bottle size %s", (coverage, bottleSize, guidance) => {
  expect(sleeveSortingGuidance({ coverage, bottleSize }, "pp").text).toContain(guidance);
});

it("refers high-coverage PET labels to the film-specific criteria", () => {
  expect(sleeveSortingGuidance({ coverage: 76 }, "clearPet").text).toContain("Crystallizable PET films have separate criteria");
});

it.each([
  [50, "up-to-500", "within RecyClass’s 50% guideline"],
  [50.1, "up-to-500", "exceeds RecyClass’s 50% guideline"],
  [70, "over-500-up-to-550", "within RecyClass’s 70% guideline"],
  [70.1, "over-550", "exceeds RecyClass’s 70% guideline"],
  [60, "up-to-550", "Select whether the bottle is above 500 mL"],
  [50, undefined, "within RecyClass’s guideline for either bottle size"],
  [70.1, undefined, "exceeds RecyClass’s guideline for either bottle size"],
] as const)("checks RecyClass sorting at %s%% and bottle size %s", (recyClassCoverage, bottleSize, guidance) => {
  expect(recyClassSortingGuidance({ recyClassCoverage, bottleSize }).text).toContain(guidance);
});

it("asks for an independent RecyClass measurement when only APR coverage is saved", () => {
  expect(recyClassSortingGuidance({ coverage: 95, bottleSize: "up-to-500" }).text).toContain("RecyClass suggests up to 50% coverage");
});
