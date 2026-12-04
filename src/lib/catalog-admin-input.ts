
import { z } from "zod";
import { CatalogError } from "@/lib/catalog-orders";

export function parseCents(value: string, label: string) {
  const cleaned = value.trim().replace(/^R\$\s*/, "");
  if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(cleaned)) {
    throw new CatalogError("Informe " + label + " no formato brasileiro, como 19,90.");
  }
  const [whole, fraction = ""] = cleaned.replace(/\./g, "").split(",");
  const result = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(result) || result > 99_999_999) throw new CatalogError("Valor inválido para " + label + ".");
  return result;
}

export function parseCatalogDate(value: string, context = "de promoção") {
  if (!value) return null;
  if (!z.iso.datetime({ local: true }).safeParse(value + ":00").success) {
    throw new CatalogError("Data ou horário " + context + " inválido.");
  }
  return new Date(value + ":00-03:00");
}

export function parsePromotion(form: FormData, price: number) {
  const amount = String(form.get("promotionPrice") ?? "").trim();
  const promotionPrice = amount ? parseCents(amount, "o preço promocional") : null;
  const promotionStart = amount ? parseCatalogDate(String(form.get("promotionStart") ?? "").trim()) : null;
  const promotionEnd = amount ? parseCatalogDate(String(form.get("promotionEnd") ?? "").trim()) : null;
  if (promotionPrice !== null && (!promotionPrice || promotionPrice >= price)) {
    throw new CatalogError("O preço promocional precisa ser menor que o preço normal e maior que zero.");
  }
  if (promotionStart && promotionEnd && promotionEnd <= promotionStart) {
    throw new CatalogError("O fim da promoção precisa ser posterior ao início.");
  }
  return { promotionPrice, promotionStart, promotionEnd };
}
