import type { StoreQuote, StoreQuoteLine } from "@/generated/prisma/client";
import type { QuoteDraft } from "@/components/admin/store-counter";
import { formatPhone, money } from "@/lib/catalog";
import { quoteDate, quoteNumber } from "@/lib/store-quotes";

type Quote = StoreQuote & { lines: StoreQuoteLine[] };

export function quoteDraft(quote: Quote): QuoteDraft {
  return {
    id: quote.id, version: quote.updatedAt.toISOString(), customer: quote.customer ?? "",
    phone: quote.phone ? formatPhone(quote.phone) : "", validUntil: quote.validUntil ? quoteDate(quote.validUntil) : "",
    paymentNote: quote.paymentNote ?? "", notes: quote.notes ?? "", discount: quote.discount, deliveryFee: quote.deliveryFee,
    lines: quote.lines.map(line => ({
      id: line.productId, name: line.name, code: line.code, price: line.unitPrice, quantity: line.quantity, available: null, unit: "UN",
    })),
  };
}

export function quoteDay(value: Date) {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC" }).format(value);
}

export function quoteWhatsapp(quote: Quote, businessName: string) {
  if (!quote.phone || quote.canceledAt) return null;
  const lines = [
    "Olá" + (quote.customer ? ", " + quote.customer : "") + "! Segue seu orçamento na " + businessName + ".",
    "", "*Orçamento " + quoteNumber(quote.number) + "*", "",
    ...quote.lines.map(line => line.quantity + " × " + line.name + " (" + line.code + ") · " + money(line.unitPrice * line.quantity)),
    "", "*Total: " + money(quote.total) + "*",
    ...(quote.discount ? ["Desconto: " + money(quote.discount)] : []),
    ...(quote.deliveryFee ? ["Frete: " + money(quote.deliveryFee)] : []),
    ...(quote.validUntil ? ["Válido até " + quoteDay(quote.validUntil)] : []),
    ...(quote.paymentNote ? ["Pagamento: " + quote.paymentNote] : []),
    ...(quote.notes ? ["Observações: " + quote.notes] : []),
  ];
  return "https://wa.me/55" + quote.phone + "?text=" + encodeURIComponent(lines.join("\n"));
}
