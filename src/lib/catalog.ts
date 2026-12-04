
export const catalogPayments = ["PIX", "CARD", "CARD_INSTALLMENTS", "DEBIT", "CREDIT"] as const;
export type Payment = (typeof catalogPayments)[number];
export type Fulfillment = "PICKUP" | "DELIVERY";
export type PaymentSettings = {
  pixEnabled: boolean;
  cardEnabled: boolean;
  debitEnabled: boolean;
  installmentsEnabled: boolean;
  maxInstallments: number;
  minimumInstallment: number;
  pixRate: number;
  cardRate: number;
  pixAllProducts: boolean;
  cardAllProducts: boolean;
  paymentPromotionStack: boolean | null;
};
export type CategoryPaymentRule = {
  pixRate: number | null;
  cardRate: number | null;
  paymentPromotionStack: boolean | null;
};
export type Component = { id: string; name: string; quantity: number };
export type Product = {
  id: string;
  slug: string;
  code: string;
  name: string;
  category: string;
  summary: string;
  imageUrl: string;
  price: number;
  stock: number;
  featured: boolean;
  isKit: boolean;
  promotionPrice: number | null;
  pixDiscount: boolean;
  cardDiscount: boolean;
  stackDiscount: boolean;
  categoryPaymentRule: CategoryPaymentRule;
};
export type CartLine = { id: string; quantity: number };
export type PricedLine = {
  productId: string;
  code: string;
  name: string;
  quantity: number;
  unitPrice: number;
  promotion: number;
  discount: number;
};
export type Quote = {
  lines: PricedLine[];
  subtotal: number;
  promotion: number;
  discount: number;
  couponCode: string | null;
  couponDiscount: number;
  fee: number | null;
  total: number | null;
  payment: Payment | null;
  installments: number | null;
  minimumInstallment: number | null;
  fulfillment: Fulfillment;
  leadTime: string | null;
  region: string | null;
  key: string;
};
export type DeliveryRegion = { city: string; district: string; state: string };
export type DeliveryZone = DeliveryRegion & { id: string; fee: number };

export const brazilStates = ["AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO"] as const;
export const maxCardInstallments = 12;
export const uncategorized = "Sem categoria";

export const maxCartLines = 20;
export const maxQuantity = 99;
export const maxOrderCents = 2_147_483_647;
const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export function money(cents: number) {
  return brl.format(cents / 100);
}

export function paymentLabel(payment: Payment | null) {
  if (payment === "PIX") return "Pix";
  if (payment === "CARD") return "Cartão à vista";
  if (payment === "DEBIT") return "Cartão de débito";
  if (payment === "CREDIT") return "Cartão de crédito à vista";
  if (payment === "CARD_INSTALLMENTS") return "Cartão de crédito parcelado";
  return "A combinar";
}

export type FulfillmentTimes = { pickupLeadTime: string | null; deliveryLeadTime: string | null };

export function estimatedLeadTime(times: FulfillmentTimes, fulfillment: Fulfillment, fee: number | null) {
  if (fulfillment === "PICKUP") return times.pickupLeadTime;
  return fee === null ? null : times.deliveryLeadTime;
}

export const orderProgressLabels = {
  TO_PREPARE: "A separar",
  READY_FOR_PICKUP: "Pronto para retirada",
  OUT_FOR_DELIVERY: "Em entrega",
  COMPLETED: "Concluído",
};

export type OrderProgress = keyof typeof orderProgressLabels;

export function isOrderProgress(value: string | undefined): value is OrderProgress {
  return typeof value === "string" && Object.hasOwn(orderProgressLabels, value);
}

export function nextOrderProgress(fulfillment: Fulfillment, progress: OrderProgress): OrderProgress | null {
  if (progress === "TO_PREPARE") return fulfillment === "PICKUP" ? "READY_FOR_PICKUP" : "OUT_FOR_DELIVERY";
  if (progress === "READY_FOR_PICKUP" || progress === "OUT_FOR_DELIVERY") return "COMPLETED";
  return null;
}

export function paymentOptions(settings: PaymentSettings): Payment[] {
  const options: Payment[] = [];
  if (settings.pixEnabled) options.push("PIX");
  if (settings.debitEnabled) options.push("DEBIT");
  if (settings.cardEnabled) options.push("CREDIT");
  if (settings.installmentsEnabled) options.push("CARD_INSTALLMENTS");
  return options;
}

export function unitAmounts(product: Pick<Product, "price" | "promotionPrice" | "pixDiscount" | "cardDiscount" | "stackDiscount" | "categoryPaymentRule">, settings: PaymentSettings, payment: Payment | null) {
  const price = product.promotionPrice ?? product.price;
  const rule = product.categoryPaymentRule;
  const stack = rule.paymentPromotionStack ?? settings.paymentPromotionStack ?? product.stackDiscount;
  const eligible = product.promotionPrice === null || stack;
  let rate = 0;
  if (eligible && payment === "PIX" && settings.pixEnabled) {
    rate = rule.pixRate ?? (settings.pixAllProducts || product.pixDiscount ? settings.pixRate : 0);
  }
  const cardAtSight = payment === "DEBIT" ? settings.debitEnabled
    : (payment === "CARD" || payment === "CREDIT") && settings.cardEnabled;
  if (eligible && cardAtSight) {
    rate = rule.cardRate ?? (settings.cardAllProducts || product.cardDiscount ? settings.cardRate : 0);
  }
  return {
    promotion: product.price - price,
    discount: Math.round(price * rate / 10_000),
  };
}

export function installmentLabel(total: number, installments: number) {
  const base = Math.floor(total / installments);
  const extra = total % installments;
  if (!extra) return installments + "× de " + money(base);
  return extra + "× de " + money(base + 1) + " + " + (installments - extra) + "× de " + money(base);
}

export function availableCreditInstallments(total: number, settings: Pick<PaymentSettings, "minimumInstallment" | "maxInstallments" | "installmentsEnabled">) {
  return settings.installmentsEnabled ? Math.min(settings.maxInstallments, Math.floor(total / settings.minimumInstallment)) : 0;
}

export function orderPaymentLabel(payment: Payment | null, installments: number | null, total: number | null) {
  if (!installments) return paymentLabel(payment);
  return paymentLabel(payment) + " · " + (total === null ? installments + " parcelas, valor a combinar após o frete" : installmentLabel(total, installments));
}

export function stockRequirements(lines: { quantity: number; components: Component[] }[]) {
  const totals = new Map<string, Component>();
  for (const line of lines) {
    for (const part of line.components) {
      const quantity = (totals.get(part.id)?.quantity ?? 0) + part.quantity * line.quantity;
      totals.set(part.id, { ...part, quantity });
    }
  }
  return [...totals.values()].sort((a, b) => a.id.localeCompare(b.id));
}

export function phoneDigits(value: string) {
  const digits = value.replace(/\D/g, "");
  return (digits.length >= 12 && digits.startsWith("55") ? digits.slice(2) : digits).slice(0, 11);
}

export function formatPhone(value: string) {
  const digits = phoneDigits(value);
  if (!digits) return "";
  if (digits.length <= 2) return "(" + digits;
  const number = digits.slice(2);
  const prefix = digits.length === 11 ? 5 : 4;
  const suffix = number.length > prefix ? "-" + number.slice(prefix) : "";
  return "(" + digits.slice(0, 2) + ") " + number.slice(0, prefix) + suffix;
}

export function normalizeRegion(value: string) {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim().replace(/\s+/g, " ");
}

export function deliveryKey({ state, city, district }: DeliveryRegion) {
  return state.trim().toUpperCase() + "|" + normalizeRegion(city) + "|" + normalizeRegion(district);
}

export function regionMapUrl(region: DeliveryRegion) {
  const query = [region.district, region.city + " - " + region.state, "Brasil"].filter(Boolean).join(", ");
  return "https://www.google.com/maps/search/?" + new URLSearchParams({ api: "1", query });
}

type MerchandiseAmounts = Pick<Quote, "subtotal" | "promotion" | "discount"> & Partial<Pick<Quote, "couponCode" | "couponDiscount">>;

export function merchandiseTotal(quote: MerchandiseAmounts) {
  return quote.subtotal - quote.promotion - quote.discount - (quote.couponDiscount ?? 0);
}

export function quoteAmounts(quote: MerchandiseAmounts & Pick<Quote, "fee" | "total" | "fulfillment" | "payment">) {
  return [
    "Subtotal dos produtos " + money(quote.subtotal),
    quote.promotion ? "Promoções −" + money(quote.promotion) : "",
    quote.discount ? "Desconto " + paymentLabel(quote.payment) + " −" + money(quote.discount) : "",
    quote.couponCode ? "Cupom " + quote.couponCode + " −" + money(quote.couponDiscount ?? 0) : "",
    quote.fulfillment === "DELIVERY" ? "Entrega " + (quote.fee === null ? "a combinar" : money(quote.fee)) : "",
    quote.total === null ? "*Subtotal com descontos " + money(merchandiseTotal(quote)) + "*" : "*Total " + money(quote.total) + "*",
  ].filter(Boolean).join("\n");
}

export function orderMessage(code: string, quote: Quote, contact: { name: string; phone: string; address?: string; fiscal?: string }) {
  const items = quote.lines.map(item =>
    `${item.quantity} × [Cód. ${item.code}] ${item.name} — ${money(item.quantity * item.unitPrice)}`,
  );
  const details = [
    quote.fulfillment === "PICKUP" ? "🏬 *Retirada no balcão*" : "🚚 *Entrega*",
    contact.address ? "*Endereço* " + contact.address : "",
    "*Prazo* " + (quote.leadTime ?? "A combinar antes da confirmação"),
    "*Pagamento* " + orderPaymentLabel(quote.payment, quote.installments, quote.total),
    quote.minimumInstallment != null ? "*Parcela mínima* " + money(quote.minimumInstallment) : "",
    "*Contato* " + contact.name + " — " + contact.phone,
  ].filter(Boolean).join("\n");
  const sections = [
    "🛍️ *Carro & Casa*\n*Pedido " + code + "*",
    "📦 *Itens do pedido*\n" + items.join("\n"),
    "🧾 *Resumo de valores*\n" + quoteAmounts(quote),
    details,
    contact.fiscal ? "🏢 " + contact.fiscal : "",
  ];
  return sections.filter(Boolean).join("\n\n----------------\n\n") + "\n\n_Aguardo a confirmação da loja._";
}
