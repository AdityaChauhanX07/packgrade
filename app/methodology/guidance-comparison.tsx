import Link from "next/link";
import { percent } from "../../components/grade-display";
import { applySwaps, holdEstimatedWeights, type PartSwap } from "../../lib/engine/fixes";
import { gradePack, shapeAdjustments, type GradeReport } from "../../lib/engine/grade";
import { findSample } from "../../lib/samples";

function estimate({ grade, score }: GradeReport) {
  return score === null ? "Ungraded" : `${grade} (${percent(score)})`;
}

function compareSwap(code: string, swap: PartSwap) {
  const sample = findSample(code);
  if (!sample) throw new Error(`Missing demo pack ${code}`);
  const before = gradePack(sample);
  const after = gradePack(applySwaps(holdEstimatedWeights(sample, before.parts), [swap]));
  return `${estimate(before)} to ${estimate(after)}`;
}

export function GuidanceComparison() {
  const sleeve = compareSwap("demo-water", { partIndex: 2, material: "en:pp-5-polypropylene" });
  const film = compareSwap("demo-chips", { partIndex: 0, material: "en:pp-5-polypropylene" });
  const tray = gradePack({
    complete: true,
    parts: [{ shape: "en:tray", material: "en:pet-transparent", weight: 15 }],
  });

  return (
    <section className="report-section" aria-labelledby="guidance-check">
      <h2 id="guidance-check">Comparison with RecyClass and APR</h2>
      <p>Three examples compare PackGrade’s estimates with design criteria for specific recycling streams. The grades shown are PackGrade’s.</p>

      <article className="guidance-case">
        <h3>PET bottle with a shrink sleeve</h3>
        <p>
          The PETG-to-PP sleeve swap moves the 500 ml bottle from <strong>{sleeve}</strong> at the same weight.
          PackGrade scores the sleeve by resin and flags possible sorting interference. <Link href="/p/demo-water">Sparkling water report</Link>
        </p>
        <p>
          RecyClass’s clear PET guide lists PETG sleeves as incompatible and low-density PP sleeves as fully compatible
          when they leave the bottle recognisable to sorters. Full, infrared-translucent PP sleeves have limited compatibility.
          RecyClass suggests 50% coverage for non-PET surfaces on bottles up to 500 ml. APR’s preferred limit is 55% for
          bottles up to 550 ml. It calls for sorting tests above that limit for non-PET labels and checks whether the finished label floats.{" "}
          <a href="https://recyclass.eu/wp-content/uploads/2026/04/RecyClass-DfR-Guidelines-Transparent-clear-light-blue-PET-bottles.pdf">RecyClass PET bottles (PDF)</a>{" · "}
          <a href="https://plasticsrecycling.org/apr-design-hub/apr-design-guide/pet-rigid/">APR PET rigid guidance</a>
        </p>
      </article>

      <article className="guidance-case">
        <h3>Chips packet with a plastic and aluminium laminate</h3>
        <p>
          Switching the packet to a single material, PP film, moves it from <strong>{film}</strong>. The model caps
          flexible plastic at {percent(shapeAdjustments.flexible.share)}. <Link href="/p/demo-chips">Potato chips report</Link>
        </p>
        <p>
          RecyClass lists PP as a fully compatible base material for coloured PP film and treats an aluminium layer as
          incompatible. Metallisation has limited compatibility, and the guide also checks pack size and sortability.
          APR’s flexible film guide covers PE, where aluminium foil renders the pack non-recyclable.{" "}
          <a href="https://recyclass.eu/wp-content/uploads/2026/04/RecyClass-DfR-Guidelines-Coloured-PP-Films.pdf">RecyClass coloured PP film (PDF)</a>{" · "}
          <a href="https://plasticsrecycling.org/apr-design-hub/apr-design-guide/pe-flexible/">APR PE flexible guidance</a>
        </p>
      </article>

      <article className="guidance-case">
        <h3>Plain clear PET tray</h3>
        <p>
          A 15 g clear PET tray with no lid or label scores <strong>{estimate(tray)}</strong> because PackGrade caps PET thermoforms.
        </p>
        <p>
          RecyClass has a dedicated clear PET thermoform guide that uses 180 µm as a thickness threshold and checks colour,
          size and other features. APR’s thermoform guide looks at clear PET resin properties, dimensions and how the shape
          sorts in the PET stream. Those details can distinguish trays with the same weight and material.{" "}
          <a href="https://recyclass.eu/wp-content/uploads/2026/04/RecyClass-DfR-Guidelines-Transparent-clear-PET-thermoforms.pdf">RecyClass clear PET thermoforms (PDF)</a>{" · "}
          <a href="https://plasticsrecycling.org/documents/res-pet-01/">APR PET thermoforms (PDF)</a>
        </p>
      </article>
    </section>
  );
}
