
type Promotion = { promotionPrice: number | null; promotionStart: Date | null; promotionEnd: Date | null };
export type PromotionSnapshot = Promotion & { price: number; stackDiscount: boolean };

export const promotionRemovals = ["end", "cancel", "delete"] as const;
export type PromotionRemoval = (typeof promotionRemovals)[number];

export const promotionLabels = {
  active: "Em promoção",
  scheduled: "Agendada",
  ended: "Encerrada",
  none: "Sem promoção",
};

export function promotionStatus(product: Promotion, now: Date): keyof typeof promotionLabels {
  if (product.promotionPrice === null) return "none";
  if (product.promotionEnd && product.promotionEnd <= now) return "ended";
  if (product.promotionStart && product.promotionStart > now) return "scheduled";
  return "active";
}

const storeTime = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Maceio", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});
const storeDateTime = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Maceio", dateStyle: "short", timeStyle: "short",
});

function localParts(date: Date) {
  return Object.fromEntries(storeTime.formatToParts(date).map(({ type, value }) => [type, value]));
}

export function promotionDateInput(date?: Date | null) {
  if (!date) return "";
  const { year, month, day, hour, minute } = localParts(date);
  return year + "-" + month + "-" + day + "T" + hour + ":" + minute;
}

export function promotionDateLabel(date: Date) {
  return storeDateTime.format(date);
}

export function storeMonthStart(date: Date) {
  const { year, month } = localParts(date);
  return new Date(year + "-" + month + "-01T00:00:00-03:00");
}
