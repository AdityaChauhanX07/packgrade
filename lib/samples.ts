import type { Pack } from "./engine/grade";

export type Sample = Pack & {
  code: string;
  name: string;
  quantity: string;
};

export const samples: readonly Sample[] = [
  {
    code: "demo-cola",
    name: "Cola",
    quantity: "500 ml",
    complete: true,
    parts: [
      { shape: "en:bottle", material: "en:pet-transparent", weight_measured: 21 },
      { shape: "en:bottle-cap", material: "en:hdpe-2-high-density-polyethylene", weight_measured: 2 },
      { shape: "en:label", material: "en:pp-5-polypropylene", weight_measured: 0.6 },
    ],
  },
  {
    code: "demo-water",
    name: "Sparkling water",
    quantity: "500 ml",
    complete: true,
    parts: [
      { shape: "en:bottle", material: "en:pet-1-polyethylene-terephthalate", weight_measured: 19 },
      { shape: "en:bottle-cap", material: "en:hdpe-2-high-density-polyethylene", weight_measured: 2 },
      { shape: "en:sleeve", material: "en:petg-polyethylene-terephthalate-glycol", weight_measured: 3.5 },
    ],
  },
  {
    code: "demo-chips",
    name: "Potato chips",
    quantity: "150 g",
    complete: true,
    parts: [
      { shape: "en:packet", material: "en:plastic-aluminium", weight_measured: 5.2 },
    ],
  },
  {
    code: "demo-spread",
    name: "Hazelnut spread",
    quantity: "400 g",
    complete: true,
    parts: [
      { shape: "en:jar", material: "en:clear-glass", weight_measured: 210 },
      { shape: "en:lid", material: "en:pp-5-polypropylene", weight_measured: 7 },
      { shape: "en:seal", material: "en:paper-and-plastic", weight_measured: 0.6 },
      { shape: "en:label", material: "en:paper", weight_measured: 1.2 },
    ],
  },
  {
    code: "demo-yogurt",
    name: "Yogurt",
    quantity: "4 × 125 g",
    complete: true,
    parts: [
      { shape: "en:pot", material: "en:ps-6-polystyrene", weight_measured: 4.5, number_of_units: 4 },
      { shape: "en:lid", material: "en:aluminium-foil", weight_measured: 0.4, number_of_units: 4 },
      { shape: "en:sleeve", material: "en:cardboard", weight_measured: 12 },
    ],
  },
  {
    code: "demo-juice",
    name: "Orange juice",
    quantity: "1 L",
    complete: true,
    parts: [
      { shape: "en:brick", material: "en:tetra-pak", weight_measured: 28 },
      { shape: "en:bottle-cap", material: "en:hdpe-2-high-density-polyethylene", weight_measured: 3 },
    ],
  },
  {
    code: "demo-cookies",
    name: "Butter cookies",
    quantity: "200 g",
    parts: [
      { shape: "en:tray", material: "en:plastic" },
      { shape: "en:film" },
      { shape: "en:box", material: "en:cardboard", weight_measured: 25 },
    ],
  },
];

export function findSample(code: string) {
  return samples.find((sample) => sample.code === code);
}
