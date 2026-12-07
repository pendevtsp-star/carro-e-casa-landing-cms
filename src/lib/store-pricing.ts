export type PricingInputs = {
  purchaseCost: number;
  purchaseFees: number;
  overhead: number;
  taxes: number;
  sellingFees: number;
  profitMargin: number;
};

export const pricingFields = [
  { name: "overhead", label: "Despesas da loja (%)" },
  { name: "taxes", label: "Impostos sobre a venda (%)" },
  { name: "sellingFees", label: "Taxas de cartão e comissões (%)" },
  { name: "profitMargin", label: "Margem de lucro desejada (%)" },
] as const;

export function calculatePricing(data: PricingInputs) {
  const cost = data.purchaseCost + data.purchaseFees;
  const expenses = data.overhead + data.taxes + data.sellingFees;
  const charges = expenses + data.profitMargin;
  if (cost <= 0 || charges >= 10_000 || Object.values(data).some(value => !Number.isSafeInteger(value) || value < 0)) return null;
  return {
    cost, charges,
    minimum: Math.ceil((cost * 10_000) / (10_000 - expenses)),
    suggested: Math.ceil((cost * 10_000) / (10_000 - charges)),
    multiplier: 10_000 / (10_000 - charges),
  };
}

export function parsePricingPercentage(raw: string) {
  const value = raw.trim();
  if (!value) return 0;
  if (!/^\d{1,2}(?:[,.]\d{1,2})?$/.test(value)) return NaN;
  const [integer, decimals = ""] = value.replace(".", ",").split(",");
  return Number(integer) * 100 + Number(decimals.padEnd(2, "0"));
}

export const pricingStatuses = ["na-meta", "abaixo-meta", "abaixo-minimo", "sem-custo"] as const;
export type PricingStatus = (typeof pricingStatuses)[number];

export function reviewPricing(price: number, inputs: PricingInputs | null): { status: PricingStatus; margin: number | null } {
  const totals = inputs && calculatePricing(inputs);
  if (!inputs || !totals || price <= 0) return { status: "sem-custo", margin: null };
  const margin = (price - totals.cost) / price - (inputs.overhead + inputs.taxes + inputs.sellingFees) / 10_000;
  const status = price < totals.minimum ? "abaixo-minimo" : price < totals.suggested ? "abaixo-meta" : "na-meta";
  return { status, margin };
}
