import { expect, it } from "vitest";
import { sleeveSortingGuidance } from "../lib/sleeve-guidance";

it.each([
  [55, "up-to-550", "within APR’s 55% preferred limit"],
  [55.1, "up-to-550", "SORT-S-01"],
  [75, "over-550", "within APR’s 75% preferred limit"],
  [75.1, "over-550", "SORT-S-01"],
  [55, undefined, "within APR’s preferred limit for either bottle size"],
  [65, undefined, "Select the bottle body volume"],
  [76, undefined, "SORT-S-01"],
] as const)("checks APR sorting at %s%% and bottle size %s", (coverage, bottleSize, guidance) => {
  expect(sleeveSortingGuidance({ coverage, bottleSize }, "pp")).toContain(guidance);
});

it("refers high-coverage PET labels to the film-specific criteria", () => {
  expect(sleeveSortingGuidance({ coverage: 76 }, "clearPet")).toContain("Crystallizable PET films have separate criteria");
});
