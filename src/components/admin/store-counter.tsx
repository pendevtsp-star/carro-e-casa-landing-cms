"use client";

import { Banknote, CreditCard, Minus, Plus, QrCode, ScanBarcode, Search, ShoppingBasket, Trash2, WalletCards } from "lucide-react";
import { useActionState, useEffect, useRef, useState, type FormEvent } from "react";
import { counterSaleAction, saveQuoteAction, searchCounterAction } from "@/app/admin/store-actions";
import { Alert } from "@/components/admin/alert";
import { adminAction, adminPanel } from "@/components/admin/admin-controls";
import { FormInput, FormTextarea } from "@/components/admin/form-input";
import { CurrencyInput } from "@/components/catalog/currency-input";
import { Button } from "@/components/ui/button";
import { availableCreditInstallments, installmentLabel, maxCartLines, maxQuantity, money } from "@/lib/catalog";
import { storePaymentLabels, storePayments, type StorePaymentOption } from "@/lib/store-labels";

type Product = Awaited<ReturnType<typeof searchCounterAction>>["products"][number];
export type CartLine = Pick<Product, "id" | "name" | "code" | "price" | "available" | "unit"> & { quantity: number };
export type QuoteDraft = {
  id: string; version: string; customer: string; phone: string; validUntil: string; paymentNote: string;
  notes: string; discount: number; deliveryFee: number; lines: CartLine[];
};
type PaymentSettings = Parameters<typeof availableCreditInstallments>[1];
const paymentIcon = { CASH: Banknote, PIX: QrCode, DEBIT: WalletCards, CREDIT: CreditCard };

type Props = { requestId: string; quote?: QuoteDraft } & (
  { mode?: "sale"; sessionId: string; settings: PaymentSettings } | { mode: "quote" }
);

export function StoreCounter(props: Props) {
  const { requestId, quote } = props;
  const quoting = props.mode === "quote";
  const locked = Boolean(quote && !quoting);
  const searchField = useRef<HTMLInputElement>(null);
  const [results, setResults] = useState<Product[]>([]);
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState(false);
  const [notice, setNotice] = useState("");
  const [cart, setCart] = useState<CartLine[]>(quote?.lines ?? []);
  const [method, setMethod] = useState<StorePaymentOption | null>(null);
  const [installments, setInstallments] = useState(1);
  const [discount, setDiscount] = useState(quote?.discount ?? 0);
  const [deliveryFee, setDeliveryFee] = useState(quote?.deliveryFee ?? 0);
  const [received, setReceived] = useState<number | null>(null);
  const [state, action, saving] = useActionState(quoting ? saveQuoteAction : counterSaleAction, {});
  const subtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const total = subtotal - discount + deliveryFee;
  const installmentsLimit = props.mode === "quote" ? 0 : availableCreditInstallments(Math.max(0, total), props.settings);
  const creditInstallments = Math.min(installments, Math.max(1, installmentsLimit));
  const quantity = cart.reduce((sum, item) => sum + item.quantity, 0);

  useEffect(() => {
    const focusSearch = (event: KeyboardEvent) => {
      if (event.key !== "F2" || !searchField.current) return;
      event.preventDefault();
      searchField.current.focus();
    };
    window.addEventListener("keydown", focusSearch);
    return () => window.removeEventListener("keydown", focusSearch);
  }, []);

  function add(product: Product) {
    const existing = cart.find(item => item.id === product.id);
    const max = quoting ? maxQuantity : Math.min(product.available ?? 0, maxQuantity);
    if ((existing?.quantity ?? 0) >= max) {
      setNotice(product.available === null ? "Confira o saldo físico deste produto antes de vender."
        : "A quantidade disponível já foi adicionada.");
      return;
    }
    if (!existing && cart.length >= maxCartLines) {
      setNotice("Esta venda atingiu o limite de itens diferentes.");
      return;
    }
    setNotice("");
    setCart(items => existing ? items.map(item => item.id === existing.id ? { ...product, price: quoting ? item.price : product.price, quantity: item.quantity + 1 } : item)
      : [...items, { ...product, quantity: 1 }]);
    if (searchField.current) {
      searchField.current.value = "";
      searchField.current.focus();
    }
    setResults([]);
    setSearched(false);
  }

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const term = String(new FormData(event.currentTarget).get("query") ?? "").trim();
    if (!term || searching || saving) return;
    setSearching(true);
    setSearched(false);
    setNotice("");
    try {
      const found = await searchCounterAction(term);
      if (found.exact && (quoting || (found.products[0]?.available ?? 0) > 0)) add(found.products[0]);
      else {
        setResults(found.products);
        setSearched(true);
      }
    } catch {
      setNotice("Não foi possível buscar produtos. Tente novamente.");
    } finally {
      setSearching(false);
    }
  }

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(19rem,1fr)]">
      <section className={adminPanel} aria-labelledby="counter-items">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-lg font-bold" id="counter-items"><ShoppingBasket className="size-5" aria-hidden /> {quoting ? "Itens do orçamento" : "Itens da venda"}</h2>
          <span className="shrink-0 text-sm text-stone-600">{quantity} {quantity === 1 ? "unidade" : "unidades"}</span>
        </div>
        {!locked && <form onSubmit={search} className="flex flex-wrap items-end gap-2">
          <label className="grid min-w-0 flex-1 gap-1.5 text-sm font-semibold">
            Nome, código interno ou código de barras
            <div className="relative">
              <ScanBarcode className="pointer-events-none absolute top-3.5 left-3 size-5 text-stone-500" aria-hidden />
              <input name="query" ref={searchField} type="search" autoComplete="off" maxLength={120} placeholder="Busque ou escaneie um produto"
                className="h-12 w-full rounded-lg border border-line bg-stone-50 pl-10 pr-3 font-normal focus-visible:outline-2 focus-visible:outline-brand-dark" />
            </div>
          </label>
          <Button type="submit" variant="secondary" disabled={searching || saving}>
            <Search className="size-4" aria-hidden /> {searching ? "Buscando…" : "Buscar"}
          </Button>
        </form>}
        {notice && <Alert tone="warning">{notice}</Alert>}
        {searched && !results.length && <p role="status" className="text-sm text-stone-600">Nenhum produto encontrado.</p>}
        {results.length > 0 && <ul aria-label="Produtos encontrados" className="divide-y divide-line rounded-lg border border-line bg-stone-50 px-3">
          {results.map(product => <li className="flex flex-wrap items-center gap-3 py-3" key={product.id}>
            <div className="min-w-0 flex-1">
              <p className="break-words font-semibold">{product.name}</p>
              <p className="text-sm text-stone-600">{product.code} · {money(product.price)} · {product.available === null ? "Sem contagem física" : product.available + " disponíveis"}</p>
            </div>
            <button type="button" className={adminAction} onClick={() => add(product)} disabled={saving || (!quoting && !product.available)}>
              <Plus className="size-4" aria-hidden /> Adicionar
            </button>
          </li>)}
        </ul>}
        {cart.length === 0 ? <div className="rounded-xl border border-dashed border-line px-4 py-9 text-center text-sm text-stone-600">
          Os produtos adicionados aparecem aqui.
        </div> : <ul aria-label={quoting ? "Itens do orçamento" : "Itens da venda"} className="divide-y divide-line">
          {cart.map(item => <li className="grid gap-3 py-3 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-center" key={item.id}>
            <div className="min-w-0">
              <p className="break-words font-semibold">{item.name}</p>
              <p className="text-sm text-stone-600">{item.code} · {money(item.price)} por {item.unit}</p>
            </div>
            {locked ? <span className="tabular-nums">{item.quantity} un.</span> : <div className="flex items-center gap-1">
              <button type="button" className={adminAction} aria-label={"Diminuir quantidade de " + item.name} disabled={saving || item.quantity <= 1}
                onClick={() => setCart(lines => lines.map(line => line.id === item.id ? { ...line, quantity: line.quantity - 1 } : line))}><Minus className="size-4" aria-hidden /></button>
              <span className="min-w-8 text-center font-semibold" aria-label="Quantidade">{item.quantity}</span>
              <button type="button" className={adminAction} aria-label={"Aumentar quantidade de " + item.name}
                disabled={saving || item.quantity >= (quoting ? maxQuantity : Math.min(maxQuantity, item.available ?? 0))}
                onClick={() => setCart(lines => lines.map(line => line.id === item.id ? { ...line, quantity: line.quantity + 1 } : line))}><Plus className="size-4" aria-hidden /></button>
              <button type="button" className={adminAction + " ml-1"} aria-label={"Remover " + item.name} disabled={saving}
                onClick={() => setCart(lines => lines.filter(line => line.id !== item.id))}><Trash2 className="size-4" aria-hidden /></button>
            </div>}
            <strong className="tabular-nums sm:text-right">{money(item.quantity * item.price)}</strong>
          </li>)}
        </ul>}
      </section>
      <form action={action} className={adminPanel + " border-amber-300 bg-amber-50/35"}>
        {props.mode !== "quote" && <input type="hidden" name="sessionId" value={props.sessionId} />}
        {quote && <>
          <input type="hidden" name="quoteId" value={quote.id} />
          <input type="hidden" name="quoteVersion" value={quote.version} />
        </>}
        <input type="hidden" name="requestId" value={requestId} />
        <input type="hidden" name="items" value={JSON.stringify(cart.map(item => ({ id: item.id, quantity: item.quantity, expectedPrice: item.price })))} />
        <h2 className="text-lg font-bold">{quoting ? "Dados do orçamento" : "Pagamento"}</h2>
        {quoting && <>
          <FormInput label="Nome do cliente (opcional)" name="customer" defaultValue={quote?.customer} maxLength={120} />
          <FormInput label="Telefone com DDD" name="phone" type="tel" inputMode="tel" defaultValue={quote?.phone} maxLength={18} />
          <FormInput label="Válido até" name="validUntil" type="date" defaultValue={quote?.validUntil} />
          <FormInput label="Condição de pagamento" name="paymentNote" defaultValue={quote?.paymentNote} maxLength={140} placeholder="Ex. Pix ou cartão" />
          <FormTextarea label="Observações" name="notes" rows={2} defaultValue={quote?.notes} />
          <CurrencyInput label="Frete" name="deliveryFee" cents={quote?.deliveryFee} onCentsChange={value => setDeliveryFee(value ?? 0)} />
        </>}
        {!quoting && <fieldset className="grid grid-cols-2 gap-2">
          <legend className="sr-only">Forma de pagamento</legend>
          {storePayments.map(payment => {
            const Icon = paymentIcon[payment];
            return <label key={payment} className="relative cursor-pointer">
              <input className="peer sr-only" type="radio" name="payment" value={payment} checked={method === payment}
                onChange={() => { setMethod(payment); setInstallments(1); setReceived(null); }} />
              <span className="flex items-center gap-2 rounded-lg border border-line bg-white px-2.5 py-2.5 text-sm font-semibold peer-checked:border-amber-500 peer-checked:bg-amber-100 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2">
                <Icon className="size-4 shrink-0" aria-hidden /> {storePaymentLabels[payment]}
              </span>
            </label>;
          })}
        </fieldset>}
        {!locked && <CurrencyInput label={quoting ? "Desconto no orçamento" : "Desconto na venda"} name="discount" cents={quote?.discount} onCentsChange={value => setDiscount(value ?? 0)} />}
        {method === "CASH" && <CurrencyInput label="Valor recebido em dinheiro" name="cashReceived" required onCentsChange={setReceived} />}
        {method === "CREDIT" && installmentsLimit >= 2 && <label className="grid gap-1.5 text-sm font-semibold">
          Parcelas
          <select name="installments" value={creditInstallments} onChange={event => setInstallments(Number(event.target.value))}
            className="h-11 rounded-lg border border-line bg-white px-3 font-normal">
            <option value={1}>À vista</option>
            {Array.from({ length: installmentsLimit - 1 }, (_, i) => i + 2).map(n =>
              <option key={n} value={n}>{installmentLabel(total, n)}</option>)}
          </select>
        </label>}
        <dl className="grid gap-2 rounded-xl border border-amber-200 bg-white p-3 text-sm">
          <div className="flex justify-between"><dt>Subtotal</dt><dd className="tabular-nums">{money(subtotal)}</dd></div>
          {discount > 0 && <div className="flex justify-between"><dt>Desconto</dt><dd className="tabular-nums">− {money(discount)}</dd></div>}
          {deliveryFee > 0 && <div className="flex justify-between"><dt>Frete</dt><dd className="tabular-nums">{money(deliveryFee)}</dd></div>}
          <div className="flex justify-between border-t border-line pt-2 text-base font-bold"><dt>Total</dt><dd className="tabular-nums">{money(Math.max(total, 0))}</dd></div>
          {method === "CASH" && received !== null && total > 0 && <div className="flex justify-between font-semibold text-emerald-800">
            <dt>{received >= total ? "Troco" : "Falta receber"}</dt><dd className="tabular-nums">{money(Math.abs(received - total))}</dd>
          </div>}
        </dl>
        {state.error && <Alert tone="warning">{state.error}</Alert>}
        <Button type="submit" disabled={saving || searching || !cart.length || discount > subtotal || total <= 0 || (!quoting && (!method || (method === "CASH" && (received ?? 0) < total)))}>
          {saving ? "Salvando…" : quoting ? "Salvar orçamento" : "Concluir venda"}
        </Button>
      </form>
    </div>
  );
}
