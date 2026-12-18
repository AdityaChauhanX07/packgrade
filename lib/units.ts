const decimal = new Intl.NumberFormat("en", { maximumFractionDigits: 1 });
const weight = new Intl.NumberFormat("en", { maximumFractionDigits: 2 });

export function percent(value: number) {
  return `${decimal.format(value)}%`;
}

export function grams(value: number) {
  return `${weight.format(value)} g`;
}

export function quantityLabel(quantity?: string | null) {
  return quantity?.replace(/(\d\s*(?:kg|mg|g|ml|cl|dl|l|oz|lb))\s*e$/i, "$1 ℮");
}
