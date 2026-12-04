
import { installmentLabel, merchandiseTotal, money, paymentLabel, type Quote } from "@/lib/catalog";

type Amounts = Pick<Quote, "subtotal" | "promotion" | "discount" | "couponCode" | "couponDiscount" | "fee" | "total" | "fulfillment" | "payment" | "installments" | "leadTime">;

export function CartTotals({ amounts, estimated = false }: { amounts: Amounts; estimated?: boolean }) {
  const { subtotal, promotion, discount, couponCode, couponDiscount, fee, total, fulfillment, payment, installments } = amounts;
  return (
    <div className="grid gap-2 rounded-xl bg-brand-dark p-4 text-white/90">
      <dl className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-1.5 text-sm tabular-nums [&>dd]:text-right">
        <dt>Subtotal dos produtos</dt><dd>{money(subtotal)}</dd>
        {promotion > 0 && <><dt className="text-emerald-300">Promoções nos produtos</dt><dd className="text-emerald-300">−{money(promotion)}</dd></>}
        {discount > 0 && <><dt className="text-emerald-300">Desconto {paymentLabel(payment)}</dt><dd className="text-emerald-300">−{money(discount)}</dd></>}
        {couponCode && <><dt className="break-words text-emerald-300">Cupom {couponCode}</dt><dd className="text-emerald-300">−{money(couponDiscount)}</dd></>}
        {fulfillment === "DELIVERY" && <><dt>Entrega</dt><dd>{fee === null ? "A combinar" : money(fee)}</dd></>}
        <div className="col-span-full mt-1 flex items-baseline justify-between gap-3 border-t border-white/20 pt-2.5">
          <dt className="font-semibold text-white">{total === null ? "Subtotal com descontos" : estimated ? "Total estimado" : "Total"}</dt>
          <dd className="text-right text-lg font-bold text-brand sm:text-xl">{money(total ?? merchandiseTotal(amounts))}</dd>
        </div>
      </dl>
      <p className="text-pretty text-sm text-white/80">
        <strong>Prazo de {fulfillment === "PICKUP" ? "retirada" : "entrega"}</strong>
        {" · " + (amounts.leadTime ?? "A combinar com a loja")}
      </p>
      {installments && <p className="text-pretty text-sm tabular-nums text-white/80">{total === null
        ? installments + " parcelas · valor após definir o frete"
        : installmentLabel(total, installments)}</p>}
    </div>
  );
}
