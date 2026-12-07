import type { ReactNode } from "react";
import { money } from "@/lib/catalog";

export function StoreAmounts({ subtotal, discount, deliveryFee, total, label = "Total", children }: {
  subtotal: number; discount: number; deliveryFee: number; total: number; label?: string; children?: ReactNode;
}) {
  return <dl className="grid gap-2 rounded-xl bg-brand-dark px-4 py-4 text-sm text-white/90 [overflow-wrap:anywhere]">
    <div className="flex items-baseline justify-between gap-2"><dt>Subtotal</dt><dd className="text-right tabular-nums">{money(subtotal)}</dd></div>
    {discount > 0 && <div className="flex items-baseline justify-between gap-2 text-emerald-300"><dt>Desconto</dt><dd className="text-right tabular-nums">− {money(discount)}</dd></div>}
    {deliveryFee > 0 && <div className="flex items-baseline justify-between gap-2"><dt>Frete</dt><dd className="text-right tabular-nums">{money(deliveryFee)}</dd></div>}
    <div className="mt-1 flex flex-wrap items-baseline justify-between gap-x-2 border-t border-white/20 pt-2">
      <dt className="font-semibold text-white">{label}</dt>
      <dd className="ml-auto text-right text-xl font-bold text-brand tabular-nums sm:text-2xl">{money(total)}</dd>
    </div>
    {children}
  </dl>;
}
