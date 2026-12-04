import { money } from "./catalog";

export const maxCouponCodeLength = 32;

export function normalizeCouponCode(code: string) {
  return code.trim().toUpperCase();
}

export function isCouponCode(code: string) {
  return code.length <= maxCouponCodeLength && /^[A-Z0-9][A-Z0-9_-]+$/.test(code);
}

export type Coupon = {
  code: string;
  kind: "PERCENT" | "FIXED";
  amount: number;
  minimumAmount: number;
  oncePerCustomer: boolean;
};

export function couponValidity(coupon: { validFrom: Date | null; validUntil: Date | null }, now: Date) {
  if (coupon.validUntil && now >= coupon.validUntil) return "expired";
  if (coupon.validFrom && now < coupon.validFrom) return "scheduled";
  return "valid";
}

export function couponMinimumMessage(minimumAmount: number) {
  return "Este cupom exige " + money(minimumAmount) + " em produtos após os outros descontos.";
}

export function couponSavings(coupon: Coupon | null, merchandise: number) {
  if (!coupon || merchandise <= 0) return 0;
  const discount = coupon.kind === "FIXED" ? coupon.amount : Math.round(merchandise * coupon.amount / 10_000);
  return Math.min(merchandise, discount);
}
