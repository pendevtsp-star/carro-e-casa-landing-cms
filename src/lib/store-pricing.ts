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
