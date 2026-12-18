import type { GradedPart, GradeReport, Pack } from "./engine/grade";
import type { RedesignProduct } from "./redesign";
import {
  petSleeveIndexes, recyClassSleeveGuidance, recyClassSortingGuidance, sleeveBottleSizes,
  sleeveCoverage, sleeveFloatGuidance, sleeveSortingGuidance, sleeveSources, type GuidanceLink, type SleeveDetails,
} from "./sleeve-guidance";
import { evidenceUrl, sleeveProtocols, sleeveTestStatuses, type SleeveProtocol } from "./sleeve-tests";
import { grams, percent } from "./units";

type Review = {
  product: RedesignProduct;
  design: Pack;
  original: GradeReport;
  revised: GradeReport;
  generatedAt?: Date;
  methodologyUrl?: string;
};

function escapeHtml(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

function reference({ label, url }: GuidanceLink) {
  return `<a href="${escapeHtml(url)}">${escapeHtml(label)}</a>`;
}

function gradeRow(label: string, report: GradeReport) {
  return `<tr><th scope="row">${label}</th><td>${report.grade ?? "Ungraded"}</td>
    <td>${report.score === null ? "—" : percent(report.score)}</td>
    <td>${grams(Math.max(0, report.totalGrams - report.recyclableGrams))}</td><td class="confidence">${report.confidence.level}</td></tr>`;
}

function partDescription(part: GradedPart | undefined) {
  if (!part) return "Excluded from the estimate";
  const estimated = part.weightSource === "estimated" ? " (estimated)" : "";
  return `${escapeHtml(part.shapeName)} · ${escapeHtml(part.materialName)}
    <small>${part.units} × ${grams(part.unitGrams)}${estimated}</small>`;
}

function coverageText(raw: SleeveDetails["coverage"]) {
  const coverage = sleeveCoverage(raw);
  return coverage === undefined ? "Not entered" : `${coverage}%`;
}

function testRecords(tests: SleeveDetails["tests"]) {
  const rows = (Object.keys(sleeveProtocols) as SleeveProtocol[]).flatMap((id) => {
    const record = tests?.[id];
    const link = evidenceUrl(record?.evidence);
    if (!record?.status && !link) return [];
    return [`<tr><th scope="row">${reference(sleeveProtocols[id])}</th>
      <td>${record?.status ? sleeveTestStatuses[record.status] : "Status not set"}</td>
      <td>${link ? reference({ label: `Evidence for ${id}`, url: link }) : "—"}</td></tr>`];
  });
  if (!rows.length) return "";
  return `<h4>Recorded tests</h4><table>
    <thead><tr><th scope="col">Protocol</th><th scope="col">Status</th><th scope="col">Evidence</th></tr></thead>
    <tbody>${rows.join("")}</tbody>
  </table>`;
}

function sleeveSection(part: GradedPart, details: SleeveDetails) {
  const sorting = sleeveSortingGuidance(details, part.material);
  const flotation = sleeveFloatGuidance(details.floatResult);
  const volume = details.bottleSize ? sleeveBottleSizes[details.bottleSize] : "Unknown";
  const floatResult = details.floatResult === "floats" ? "Floats" : details.floatResult === "sinks" ? "Sinks" : "Not tested";
  const aprProtocols = [...(sorting.protocols ?? []), ...(flotation.protocols ?? [])];
  const aprLinks = [sleeveSources.apr, ...aprProtocols.map((id) => sleeveProtocols[id])];

  return `<article>
    <h3>Part ${part.index + 1} · ${escapeHtml(part.materialName)}</h3>
    <dl class="measurements">
      <div><dt>Bottle body volume</dt><dd>${escapeHtml(volume)}</dd></div>
      <div><dt>Float test in water</dt><dd>${floatResult}</dd></div>
      <div><dt>APR sleeve coverage</dt><dd><span>${coverageText(details.coverage)}</span><small>Side wall and shoulder</small></dd></div>
      <div><dt>RecyClass non-PET coverage</dt><dd><span>${coverageText(details.recyClassCoverage)}</span><small>Bottle surface covered by non-PET decoration</small></dd></div>
    </dl>
    <div class="findings">
      <section>
        <h4>APR</h4>
        <ul><li>${escapeHtml(sorting.text)}</li><li>${escapeHtml(flotation.text)}</li></ul>
        <ul class="references">${aprLinks.map((link) => `<li>${reference(link)}</li>`).join("")}</ul>
      </section>
      <section>
        <h4>RecyClass</h4>
        <ul><li>${escapeHtml(recyClassSortingGuidance(details).text)}</li><li>${escapeHtml(recyClassSleeveGuidance(part.material, details.floatResult))}</li></ul>
        <ul class="references"><li>${reference(sleeveSources.recyClass)}</li><li>${reference(sleeveProtocols["SEP-01"])}</li></ul>
      </section>
    </div>
    ${testRecords(details.tests)}
  </article>`;
}

export function redesignReviewHtml({
  product, design, original, revised, generatedAt = new Date(), methodologyUrl = "https://packgrade-arbiter.vercel.app/methodology",
}: Review) {
  const revisedParts = new Map(revised.parts.map((part) => [part.index, part]));
  const parts = original.parts.map((part) => `<tr><th scope="row">${part.index + 1}</th>
    <td>${partDescription(part)}</td><td>${partDescription(revisedParts.get(part.index))}</td></tr>`);
  const sleeveIndexes = petSleeveIndexes(revised);
  const sleeves = revised.parts.filter(({ index }) => sleeveIndexes.has(index))
    .map((part) => sleeveSection(part, design.parts[part.index].sleeve ?? {}));
  const name = escapeHtml(product.name);
  const date = new Intl.DateTimeFormat("en", { dateStyle: "long" }).format(generatedAt);

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${name} | PackGrade redesign review</title>
  <style>
    @page { size: letter; margin: 0.55in; }
    body { max-width: 54rem; margin: 2rem auto; padding: 0 1rem; font: 1rem/1.5 system-ui, sans-serif; color: #0f1e30; overflow-wrap: anywhere; }
    header { border-block: 3px solid currentColor; padding: .65rem 0; }
    .reference-label { letter-spacing: .05em; font-size: .85em; text-transform: uppercase; }
    .confidence { text-transform: capitalize; }
    thead { display: table-header-group; background: #f2f1ec; }
    thead th { border-bottom-color: currentColor; }
    h1, h2, h3, h4, header p { margin: 0; }
    h2 { margin-top: 1.5rem; }
    article { border-top: 1px solid #b2bfca; margin-top: .75rem; padding-top: .75rem; }
    table { width: 100%; border-collapse: collapse; margin-top: .5rem; }
    th, td { border-bottom: 1px solid #b2bfca; padding: .45rem; text-align: left; vertical-align: top; }
    small { display: block; }
    .measurements, .findings { display: grid; gap: .75rem; grid-template-columns: repeat(2, minmax(0, 1fr)); }
    dt { font-size: .9rem; } dd { margin: 0; font-weight: 600; }
    dd small { font-weight: 400; }
    ul { margin: .35rem 0 .65rem; padding-left: 1.2rem; }
    .references { font-size: .9rem; }
    .findings + h4 { margin-top: 1rem; }
    a { color: inherit; overflow-wrap: anywhere; }
    footer { margin-top: 1.5rem; border-top: 1px solid #b2bfca; padding-top: .5rem; font-size: .9rem; }
    @media (max-width: 35rem) { .measurements, .findings { grid-template-columns: minmax(0, 1fr); } }
    @media print {
      body { margin: 0; padding: 0; color: #111; font: 10pt/1.28 system-ui, sans-serif; }
      h2 { font-size: 14pt; margin-top: .65rem; }
      article { margin-top: .35rem; padding-top: .35rem; }
      th, td { padding: .25rem; }
      .measurements { margin-block: .4rem; }
      .findings ul { margin-block: .25rem .4rem; }
      footer { margin-top: .55rem; break-inside: avoid; }
      h2, h3, h4 { break-after: avoid; }
      tr, .findings section { break-inside: avoid; }
    }
  </style>
</head>
<body>
  <header>
    <p class="reference-label">PackGrade · ${escapeHtml(product.code)}</p>
    <h1>${name} redesign review</h1>
    <p>Generated on ${date}</p>
  </header>
  <main>
    <section>
      <h2>PackGrade estimates</h2>
      <table>
        <thead><tr><th scope="col">Design</th><th scope="col">Grade</th><th scope="col">Recyclable by weight</th><th scope="col">Non-recyclable per pack</th><th scope="col">Confidence</th></tr></thead>
        <tbody>${gradeRow("Original", original)}${gradeRow("Redesign", revised)}</tbody>
      </table>
    </section>
    <section>
      <h2>Packaging parts</h2>
      <table>
        <thead><tr><th scope="col">Part</th><th scope="col">Original</th><th scope="col">Redesign</th></tr></thead>
        <tbody>${parts.join("")}</tbody>
      </table>
    </section>
    ${sleeves.length ? `<section><h2>PET bottle sleeve findings</h2>${sleeves.join("")}</section>` : ""}
  </main>
  <footer>
    PackGrade estimates recycling potential by weight. The grades do not certify a pack.${sleeves.length ? " Guidance findings use the recorded redesign inputs." : ""}
    <br>Methodology · ${reference({ label: methodologyUrl, url: methodologyUrl })}
  </footer>
</body>
</html>`;
}
