const decimal = new Intl.NumberFormat("en", { maximumFractionDigits: 1 });
const weight = new Intl.NumberFormat("en", { maximumFractionDigits: 2 });

export function percent(value: number) {
  return `${decimal.format(value)}%`;
}

export function grams(value: number) {
  return `${weight.format(value)} g`;
}
