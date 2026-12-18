import { expect, it } from "vitest";
import { createRedesignHash, readRedesignHash } from "../lib/redesign";
import { findSample } from "../lib/samples";
import { readSleeveTests } from "../lib/sleeve-tests";

it("preserves per-protocol progress and evidence in a shared redesign", () => {
  const original = findSample("demo-water")!;
  const parts = [...original.parts];
  parts[2] = { ...parts[2], sleeve: { tests: {
    "PET-S-05": { status: "completed", evidence: " https://example.org/lab?run=2&part=3 " },
    "SEP-01": { status: "planned" },
  } } };
  const link = createRedesignHash({ product: original, original, design: { ...original, parts } });
  if (!("hash" in link)) throw new Error(link.error);
  expect(readRedesignHash(link.hash)?.design.parts[2].sleeve?.tests).toEqual({
    "PET-S-05": { status: "completed", evidence: "https://example.org/lab?run=2&part=3" },
    "SEP-01": { status: "planned" },
  });

  const stored = JSON.parse(Buffer.from(link.hash.slice("#design=".length), "base64url").toString());
  stored.design[2][6].tests["PET-S-05"].evidence = "javascript:alert(1)";
  const altered = "#design=" + Buffer.from(JSON.stringify(stored)).toString("base64url");
  expect(readRedesignHash(altered)).toBeNull();
});

it.each(["javascript:alert(1)", "data:text/html,unsafe", "//example.org/file", "https://user:pass@example.org/report"])(
  "rejects unsafe evidence URLs", (evidence) => expect(readSleeveTests({ "PET-S-05": { evidence } })).toBeNull(),
);

it("rejects unknown protocols or statuses and skips empty entries", () => {
  expect(readSleeveTests({ other: { status: "planned" } })).toBeNull();
  expect(readSleeveTests({ "PET-S-05": { status: "approved" } })).toBeNull();
  expect(readSleeveTests({ "PET-S-05": { evidence: " " } })).toEqual({});
});
