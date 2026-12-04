
import { installmentLabel, merchandiseTotal, money, paymentLabel, type Quote } from "@/lib/catalog";

type Amounts = Pick<Quote, "subtotal" | "promotion" | "discount" | "couponCode" | "couponDiscount" | "fee" | "total" | "fulfillment" | "payment" | "installments" | "leadTime">;

export function CartTotals({ amounts, estimated = false }: { amounts: Amounts; estimated?: boolean }) {
  const { subtotal, promotion, discount, couponCode, couponDiscount, fee, total, fulfillment, payment, installments } = amounts;
  return (
    <div className="grid gap-2 rounded-lg border border-neutral-200 bg-neutral-50 p-3">
      <dl className="grid grid-cols-[1fr_auto] items-baseline gap-x-3 gap-y-1.5 text-sm">
        <dt>Subtotal dos produtos</dt><dd>{money(subtotal)}</dd>
        {promotion > 0 && <><dt className="text-green-800">Promoções nos produtos</dt><dd className="text-green-800">−{money(promotion)}</dd></>}
        {discount > 0 && <><dt className="text-green-800">Desconto {paymentLabel(payment)}</dt><dd className="text-green-800">−{money(discount)}</dd></>}
        {couponCode && <><dt className="break-words text-green-800">Cupom {couponCode}</dt><dd className="text-green-800">−{money(couponDiscount)}</dd></>}
        {fulfillment === "DELIVERY" && <><dt>Entrega</dt><dd>{fee === null ? "A combinar" : money(fee)}</dd></>}
        <dt className="mt-1 border-t border-neutral-200 pt-2 font-bold">{total === null ? "Subtotal com descontos" : estimated ? "Total estimado" : "Total"}</dt>
        <dd className="mt-1 border-t border-neutral-200 pt-2 font-bold">{money(total ?? merchandiseTotal(amounts))}</dd>
      </dl>
      <p className="text-sm text-neutral-700">
        <strong>Prazo de {fulfillment === "PICKUP" ? "retirada" : "entrega"}</strong>
        {" · " + (amounts.leadTime ?? "A combinar com a loja")}
      </p>
      {installments && <p className="text-sm text-neutral-700">{total === null
        ? installments + " parcelas · valor após definir o frete"
        : installmentLabel(total, installments)}</p>}
    </div>
  );
}
