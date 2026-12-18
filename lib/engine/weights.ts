import { glassMaterials, metalMaterials, paperMaterials, type Material } from "./materials";
import { shapeGroups, type Shape } from "./shapes";

export function positiveNumber(value: unknown) {
  if (typeof value !== "string" && typeof value !== "number") return undefined;
  const number = typeof value === "number" ? value : Number(value.trim());
  return Number.isFinite(number) && number > 0 ? number : undefined;
}

export type Quantity = { amount: number; unit: "g" | "ml"; units: number };

const quantityUnits = {
  mg: [0.001, "g"],
  g: [1, "g"],
  kg: [1000, "g"],
  ml: [1, "ml"],
  cl: [10, "ml"],
  dl: [100, "ml"],
  l: [1000, "ml"],
} as const;

export function parseQuantity(value?: string | null): Quantity | undefined {
  if (typeof value !== "string") return undefined;
  const match = /^\s*(?:(\d+)\s*[x×]\s*)?(\d+(?:[.,]\d+)?)\s*(mg|kg|g|ml|cl|dl|l)\s*$/i.exec(value);
  if (!match) return undefined;
  const [scale, unit] = quantityUnits[match[3].toLowerCase() as keyof typeof quantityUnits];
  const units = Number(match[1] ?? 1);
  const amount = Number(match[2].replace(",", ".")) * scale;
  if (!Number.isSafeInteger(units) || units < 1 || !Number.isFinite(amount) || amount <= 0) return undefined;
  return { amount, unit, units };
}

export function estimateWeight(shape: Shape, material: Material, contents?: Quantity) {
  const grams = contents?.unit === "g" ? contents.amount : undefined;
  const ml = contents?.unit === "ml" ? contents.amount : undefined;
  const glass = glassMaterials.has(material);
  const metal = metalMaterials.has(material);
  const paper = paperMaterials.has(material);

  function scale(amount: number | undefined, factor: number, min: number, max: number, fallback: number) {
    if (amount === undefined) return fallback;
    return Math.min(max, Math.max(min, amount * factor));
  }

  switch (shape) {
    case "bottle":
      return glass ? scale(ml, 0.55, 120, 900, 350) : scale(ml, 0.045, 8, 120, 25);
    case "drinkCan":
      return scale(ml, 0.04, 9, 40, 13);
    case "can":
    case "foodCan":
      return shape === "can" && ml ? scale(ml, 0.04, 9, 40, 13) : scale(grams, 0.13, 20, 120, 45);
    case "jar":
      return glass ? scale(grams, 0.5, 80, 700, 220) : scale(grams, 0.06, 10, 80, 30);
    case "pot":
      return scale(grams, 0.04, 3, 60, 8);
    case "tray":
      return paper ? 20 : metal ? 10 : 15;
    case "box":
      return scale(grams, 0.1, 10, 300, 40);
    case "carton":
      return scale(ml, 0.03, 6, 60, 28);
    case "cap":
      return metal ? 2.5 : 2;
    case "lid":
      return metal ? 8 : paper ? 3 : 5;
    case "seal":
      return 0.5;
    case "cork":
      return 5;
    case "flexible":
      return scale(grams, 0.03, 1, 40, 5);
    case "label":
      return 1;
    case "sleeve":
      return paper ? 15 : 3;
    case "teaBag":
      return 0.3;
    case "straw":
      return 0.5;
    case "capsule":
      return 3;
    case "blister":
      return 5;
    case "unknown":
      return 10;
    default:
      return shapeGroups[shape] === "small" ? 2 : paper ? 10 : 5;
  }
}
