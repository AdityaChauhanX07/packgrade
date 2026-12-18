import { expect, it } from "vitest";
import { gradePack } from "../lib/engine/grade";
import { redesignReviewHtml } from "../lib/redesign-review";
import { findSample } from "../lib/samples";

it("keeps unmeasured values explicit and escapes names in the downloaded document", () => {
  const design = findSample("demo-water")!;
  const grade = gradePack(design);
  const review = redesignReviewHtml({
    product: { code: design.code, name: "Drink <img src=x> & friends" }, design, original: grade, revised: grade,
  });

  expect(review).toContain("Drink &lt;img src=x&gt; &amp; friends");
  expect(review).not.toContain("<img");
  expect(review).toContain("APR sleeve coverage</dt><dd><span>Not entered</span>");
  expect(review).toContain("RecyClass non-PET coverage</dt><dd><span>Not entered</span>");
  expect(review).toContain("Float test in water</dt><dd>Not tested");
  expect(review).toContain("PET-S-05.pdf");
  expect(review).not.toContain("PET-CG-02_rev8.pdf");
  expect(review).not.toContain("SORT-S-01-NIR.pdf");
});

it("reports a redesign without PET sleeves using its grades and packaging parts", () => {
  const design = findSample("demo-chips")!;
  const grade = gradePack(design);
  const review = redesignReviewHtml({ product: design, design, original: grade, revised: grade });

  expect(review).toContain("PackGrade estimates");
  expect(review).toContain("Packaging parts");
  expect(review).not.toContain("PET bottle sleeve findings");
});
