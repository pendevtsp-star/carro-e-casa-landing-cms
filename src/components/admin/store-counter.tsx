"use client";

import { Banknote, Check, ClipboardPenLine, CreditCard, Minus, Plus, QrCode, ScanBarcode, Search, ShoppingBasket, Trash2, UserRound, WalletCards } from "lucide-react";
import { useActionState, useEffect, useRef, useState, type FormEvent } from "react";
import { counterSaleAction, saveQuoteAction } from "@/app/admin/store-actions";
import { AdminBadge, AdminSectionTitle, adminTones, type AdminTone } from "@/components/admin/admin-visual";
import { StoreAmounts } from "@/components/admin/store-amounts";
import type { CounterCustomer } from "@/components/admin/store-customer-form";
import { StoreCustomerPicker } from "@/components/admin/store-customer-picker";
import type { findCounterProducts } from "@/lib/store-operations";
import { cn } from "@/lib/utils";
import { Notification, useAdminNotification } from "@/components/admin/toast";
import { adminAction, adminPanel } from "@/components/admin/admin-controls";
import { FormInput, FormTextarea } from "@/components/admin/form-input";
import { CurrencyInput } from "@/components/catalog/currency-input";
import { Button } from "@/components/ui/button";
import { availableCreditInstallments, formatPhone, installmentLabel, maxCartLines, maxQuantity, money } from "@/lib/catalog";
import { storePaymentLabels, storePayments, type StorePaymentOption } from "@/lib/store-labels";

type Matches = Awaited<ReturnType<typeof findCounterProducts>>;
type Product = Matches["products"][number];

async function suggestProducts(term: string, signal: AbortSignal): Promise<Matches> {
  const response = await fetch("/api/admin/operacao/produtos?" + new URLSearchParams({ busca: term }), { signal });
  if (!response.ok) throw new Error("Falha na busca");
  return response.json();
}
export type CartLine = Pick<Product, "id" | "name" | "code" | "price" | "available" | "unit"> & { quantity: number };
export type QuoteDraft = {
  id: string; version: string; customer: string; phone: string; validUntil: string; paymentNote: string;
  notes: string; discount: number; deliveryFee: number; lines: CartLine[];
};
type PaymentSettings = Parameters<typeof availableCreditInstallments>[1];
const paymentStyle = {
  CASH: { icon: Banknote, tone: "emerald" },
  PIX: { icon: QrCode, tone: "sky" },
  DEBIT: { icon: WalletCards, tone: "indigo" },
  CREDIT: { icon: CreditCard, tone: "violet" },
} as const satisfies Record<StorePaymentOption, { icon: typeof Banknote; tone: AdminTone }>;

type SaleProps = { mode?: "sale"; sessionId: string; settings: PaymentSettings; customerLabel?: string };
type Props = { requestId: string; quote?: QuoteDraft } & (SaleProps | { mode: "quote" | "order" });

export function StoreCounter(props: Props) {
  const { requestId, quote } = props;
  const sale = "sessionId" in props ? props : null;
  const quoting = !sale;
  const reserving = props.mode === "order";
  const itemLabel = reserving ? "Itens do pedido" : quoting ? "Itens do orçamento" : "Itens da venda";
  const locked = Boolean(quote && !quoting);
  const searchField = useRef<HTMLInputElement>(null);
  const paymentField = useRef<HTMLInputElement>(null);
  const firstMatch = useRef<HTMLButtonElement>(null);
  const customerDialog = useRef<HTMLDialogElement>(null);
  const cancelSuggestion = useRef<() => void>(null);
  const manualSearch = useRef<AbortController>(null);
  const [query, setQuery] = useState("");
  const [lookup, setLookup] = useState<{ term: string; found?: Matches } | null>(null);
  const [customer, setCustomer] = useState<CounterCustomer | null>(null);
  const notify = useAdminNotification();
  const term = query.trim();
  const current = term && lookup?.term === term ? lookup.found : undefined;
  const results = current?.products ?? [];
  const searching = Boolean(term && lookup?.term !== term);
  const [cart, setCart] = useState<CartLine[]>(quote?.lines ?? []);
  const [method, setMethod] = useState<StorePaymentOption | null>(null);
  const [installments, setInstallments] = useState(1);
  const [discount, setDiscount] = useState(quote?.discount ?? 0);
  const [deliveryFee, setDeliveryFee] = useState(quote?.deliveryFee ?? 0);
  const [received, setReceived] = useState<number | null>(null);
  const [state, action, saving] = useActionState(quoting ? saveQuoteAction : counterSaleAction, {});
  const subtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const total = subtotal - discount + deliveryFee;
  const installmentsLimit = sale ? availableCreditInstallments(Math.max(0, total), sale.settings) : 0;
  const creditInstallments = Math.min(installments, Math.max(1, installmentsLimit));
  const quantity = cart.reduce((sum, item) => sum + item.quantity, 0);

  useEffect(() => {
    const shortcuts = (event: KeyboardEvent) => {
      if (document.querySelector("dialog:modal") || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === "F2" && searchField.current) { event.preventDefault(); searchField.current.focus(); }
      if (event.key === "F4" && paymentField.current) { event.preventDefault(); paymentField.current.focus(); }
      if (event.key === "F8" && customerDialog.current) { event.preventDefault(); customerDialog.current.showModal(); }
    };
    window.addEventListener("keydown", shortcuts);
    return () => window.removeEventListener("keydown", shortcuts);
  }, []);

  useEffect(() => {
    if (!term) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const found = await suggestProducts(term, controller.signal);
        if (!controller.signal.aborted) setLookup({ term, found });
      } catch {
        if (controller.signal.aborted) return;
        setLookup({ term });
        notify("Não foi possível buscar produtos. Tente novamente.", "error");
      }
    }, 220);
    const cancel = () => { window.clearTimeout(timer); controller.abort(); };
    cancelSuggestion.current = cancel;
    return cancel;
  }, [notify, term]);

  function add(product: Product) {
    const existing = cart.find(item => item.id === product.id);
    const max = props.mode === "quote" ? maxQuantity : Math.min(product.available ?? 0, maxQuantity);
    if ((existing?.quantity ?? 0) >= max) {
      notify(product.available === null ? "Confira o saldo físico deste produto antes de vender."
        : "A quantidade disponível já foi adicionada.", "warning");
      return;
    }
    if (!existing && cart.length >= maxCartLines) {
      notify("Esta venda atingiu o limite de itens diferentes.", "warning");
      return;
    }
    setCart(items => existing ? items.map(item => item.id === existing.id ? { ...product, price: quoting ? item.price : product.price, quantity: item.quantity + 1 } : item)
      : [...items, { ...product, quantity: 1 }]);
    setQuery("");
    setLookup(null);
    searchField.current?.focus();
  }

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!term || saving || manualSearch.current) return;
    cancelSuggestion.current?.();
    const controller = new AbortController();
    manualSearch.current = controller;
    try {
      const found = current ?? await suggestProducts(term, controller.signal);
      if (controller.signal.aborted) return;
      if (found.exact && (props.mode === "quote" || (found.products[0]?.available ?? 0) > 0)) add(found.products[0]);
      else setLookup({ term, found });
    } catch {
      if (!controller.signal.aborted) {
        setLookup({ term });
        notify("Não foi possível buscar produtos. Tente novamente.", "error");
      }
    } finally {
      if (manualSearch.current === controller) manualSearch.current = null;
    }
  }

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(19rem,1fr)]">
      {!quoting && <div className="flex flex-wrap gap-2 rounded-xl border border-indigo-200 bg-indigo-50 p-2 lg:col-span-2">
        {!locked && <button type="button" className={adminAction} onClick={() => searchField.current?.focus()}><Search className="size-4" aria-hidden /> Buscar produto <kbd className="hidden text-xs text-indigo-800 sm:inline">F2</kbd></button>}
        <button type="button" className={adminAction} onClick={() => paymentField.current?.focus()}><WalletCards className="size-4" aria-hidden /> Ir ao pagamento <kbd className="hidden text-xs text-indigo-800 sm:inline">F4</kbd></button>
        {!sale?.customerLabel && <button type="button" className={adminAction} onClick={() => customerDialog.current?.showModal()}><UserRound className="size-4" aria-hidden /> Identificar cliente <kbd className="hidden text-xs text-indigo-800 sm:inline">F8</kbd></button>}
      </div>}
      <section className={adminPanel} aria-labelledby="counter-items">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <AdminSectionTitle id="counter-items" icon={ShoppingBasket} tone={quoting ? "indigo" : "amber"}>{itemLabel}</AdminSectionTitle>
          <AdminBadge tone={quoting ? "indigo" : "amber"}>{quantity} {quantity === 1 ? "unidade" : "unidades"}</AdminBadge>
        </div>
        {!locked && <form onSubmit={search} className={cn("flex flex-wrap items-end gap-2 rounded-xl border p-3", adminTones[quoting ? "indigo" : "amber"].surface)}>
          <label className="grid min-w-0 flex-1 basis-52 gap-1.5 text-sm font-semibold">
            Nome, código interno ou código de barras
            <div className="relative">
              <ScanBarcode className="pointer-events-none absolute top-2 left-2 size-8 rounded-lg bg-brand/20 p-1.5 text-brand-dark" aria-hidden />
              <input name="query" ref={searchField} type="search" autoComplete="off" maxLength={120} placeholder="Busque ou escaneie um produto"
                value={query} onChange={event => { manualSearch.current?.abort(); setQuery(event.target.value); }}
                onKeyDown={event => { if (event.key === "ArrowDown" && firstMatch.current) { event.preventDefault(); firstMatch.current.focus(); } }}
                className="h-12 w-full rounded-lg border border-line bg-white pl-12 pr-3 font-normal focus-visible:outline-2 focus-visible:outline-brand-dark" />
            </div>
          </label>
          <Button type="submit" variant="secondary" disabled={saving || !term}>
            <Search className="size-4" aria-hidden /> {searching ? "Buscando…" : "Buscar"}
          </Button>
        </form>}
        {current && !results.length && <p className="text-sm text-stone-600">Nenhum produto encontrado.</p>}
        {results.length > 0 && <ul aria-label="Produtos encontrados" className="max-h-80 overflow-y-auto divide-y divide-sky-100 rounded-xl border border-sky-200 bg-sky-50/65 px-3">
          {results.map((product, index) => <li className="flex flex-wrap items-center gap-3 py-3" key={product.id}>
            <div className="min-w-0 flex-1">
              <p className="break-words font-semibold">{product.name}</p>
              <p className="text-sm text-stone-600">{product.code} · {money(product.price)} · {product.available === null ? "Sem contagem física" : product.available + " disponíveis"}</p>
            </div>
            <button ref={index === 0 ? firstMatch : undefined} type="button" className={cn(adminAction, "border-sky-200 text-sky-950 hover:bg-sky-100")} onClick={() => add(product)} disabled={saving || (props.mode !== "quote" && !product.available)}>
              <Plus className="size-4" aria-hidden /> Adicionar
            </button>
          </li>)}
        </ul>}
        {cart.length === 0 ? <div className="rounded-xl border border-dashed border-stone-300 bg-stone-50 px-4 py-9 text-center text-sm text-stone-700">
          Os produtos adicionados aparecem aqui.
        </div> : <ul aria-label={itemLabel} className="grid gap-2">
          {cart.map(item => <li className="grid min-w-0 gap-3 rounded-xl border border-stone-200 bg-stone-50/65 p-3 md:grid-cols-[minmax(0,1fr)_auto_auto] md:items-center" key={item.id}>
            <div className="min-w-0">
              <p className="break-words font-semibold">{item.name}</p>
              <p className="text-sm text-stone-600">{item.code} · {money(item.price)} por {item.unit}</p>
            </div>
            {locked ? <span className="tabular-nums">{item.quantity} un.</span> : <div className="flex items-center gap-1">
              <button type="button" className={adminAction} aria-label={"Diminuir quantidade de " + item.name} disabled={saving || item.quantity <= 1}
                onClick={() => setCart(lines => lines.map(line => line.id === item.id ? { ...line, quantity: line.quantity - 1 } : line))}><Minus className="size-4" aria-hidden /></button>
              <span className="min-w-8 text-center font-semibold" aria-label="Quantidade">{item.quantity}</span>
              <button type="button" className={adminAction} aria-label={"Aumentar quantidade de " + item.name}
                disabled={saving || item.quantity >= (props.mode === "quote" ? maxQuantity : Math.min(maxQuantity, item.available ?? 0))}
                onClick={() => setCart(lines => lines.map(line => line.id === item.id ? { ...line, quantity: line.quantity + 1 } : line))}><Plus className="size-4" aria-hidden /></button>
              <button type="button" className={cn(adminAction, "ml-1 border-rose-200 text-rose-800 hover:bg-rose-100")} aria-label={"Remover " + item.name} disabled={saving}
                onClick={() => setCart(lines => lines.filter(line => line.id !== item.id))}><Trash2 className="size-4" aria-hidden /></button>
            </div>}
            <strong className="text-brand-dark tabular-nums md:text-right">{money(item.quantity * item.price)}</strong>
          </li>)}
        </ul>}
      </section>
      <form action={action} className={cn(adminPanel, adminTones[quoting ? "indigo" : "amber"].surface)}>
        {sale && <>
          <input type="hidden" name="sessionId" value={sale.sessionId} />
          <input type="hidden" name="customerId" value={customer?.id ?? ""} />
        </>}
        {quote && <>
          <input type="hidden" name="quoteId" value={quote.id} />
          <input type="hidden" name="quoteVersion" value={quote.version} />
        </>}
        <input type="hidden" name="requestId" value={requestId} />
        <input type="hidden" name="items" value={JSON.stringify(cart.map(item => ({ id: item.id, quantity: item.quantity, expectedPrice: item.price })))} />
        {reserving && <input type="hidden" name="reserve" value="1" />}
        <AdminSectionTitle tone={quoting ? "indigo" : "amber"} icon={quoting ? ClipboardPenLine : WalletCards}>{reserving ? "Dados do pedido" : quoting ? "Dados do orçamento" : "Pagamento"}</AdminSectionTitle>
        {quoting && <>
          <FormInput label={reserving ? "Nome do cliente" : "Nome do cliente (opcional)"} name="customer" defaultValue={quote?.customer} maxLength={120} required={reserving} />
          <FormInput label="Telefone com DDD" name="phone" type="tel" inputMode="tel" defaultValue={quote?.phone} maxLength={18} />
          {!reserving && <FormInput label="Válido até" name="validUntil" type="date" defaultValue={quote?.validUntil} />}
          <FormInput label="Condição de pagamento" name="paymentNote" defaultValue={quote?.paymentNote} maxLength={140} placeholder="Ex. Pix ou cartão" />
          <FormTextarea label="Observações" name="notes" rows={2} defaultValue={quote?.notes} />
          <CurrencyInput label="Frete" name="deliveryFee" cents={quote?.deliveryFee} onCentsChange={value => setDeliveryFee(value ?? 0)} />
        </>}
        {!quoting && <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-indigo-100 bg-white p-2.5 text-sm">
          <span>{sale?.customerLabel ? <strong>{sale.customerLabel}</strong> : customer
            ? <><strong>{customer.name}</strong>{customer.phone && " · " + formatPhone(customer.phone)}</> : "Cliente não identificado"}</span>
          {!sale?.customerLabel && <div className="flex flex-wrap gap-1">
            <button type="button" className={adminAction} onClick={() => customerDialog.current?.showModal()}>{customer ? "Trocar cliente" : "Vincular cliente"}</button>
            {customer && <button type="button" className={adminAction} onClick={() => setCustomer(null)}>Remover</button>}
          </div>}
        </div>}
        {!quoting && <fieldset className="grid grid-cols-2 gap-2">
          <legend className="sr-only">Forma de pagamento</legend>
          {storePayments.map(payment => {
            const { icon: Icon, tone } = paymentStyle[payment];
            return <label key={payment} className="relative cursor-pointer">
              <input className="peer sr-only" ref={payment === "CASH" ? paymentField : undefined} type="radio" name="payment" value={payment} checked={method === payment}
                onChange={() => { setMethod(payment); setInstallments(1); setReceived(null); }} />
              <span className="flex min-h-11 items-center gap-2 rounded-xl border border-stone-200 bg-white px-2 py-1.5 text-sm font-semibold hover:border-stone-400 peer-checked:border-amber-700 peer-checked:bg-amber-100 peer-checked:ring-1 peer-checked:ring-amber-700 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2">
                <span className={cn("grid size-7 shrink-0 place-items-center rounded-lg border", adminTones[tone].badge)}><Icon className="size-4" aria-hidden /></span>
                <span className="min-w-0 break-words">{storePaymentLabels[payment]}</span>
                {method === payment && <Check className="ml-auto size-3.5 shrink-0 text-amber-950" aria-hidden />}
              </span>
            </label>;
          })}
        </fieldset>}
        {!locked && <CurrencyInput label={reserving ? "Desconto no pedido" : quoting ? "Desconto no orçamento" : "Desconto na venda"} name="discount" cents={quote?.discount} onCentsChange={value => setDiscount(value ?? 0)} />}
        {method === "CASH" && <CurrencyInput label="Valor recebido em dinheiro" name="cashReceived" required onCentsChange={setReceived} />}
        {method === "CREDIT" && sale && <label className="grid gap-1.5 text-sm font-semibold">
          Parcelas
          <select name="installments" value={creditInstallments} onChange={event => setInstallments(Number(event.target.value))}
            className="h-11 rounded-lg border border-line bg-white px-3 font-normal">
            <option value={1}>1× à vista · {money(Math.max(0, total))}</option>
            {Array.from({ length: Math.max(0, installmentsLimit - 1) }, (_, i) => i + 2).map(n =>
              <option key={n} value={n}>{installmentLabel(total, n)}</option>)}
          </select>
          <span className="text-xs font-normal text-stone-700">{sale.settings.installmentsEnabled
            ? "Parcela mínima de " + money(sale.settings.minimumInstallment) + ". Selecione as parcelas já aprovadas na maquineta."
            : "Parcelamento desativado em Pagamento e entrega."}</span>
        </label>}
        <StoreAmounts subtotal={subtotal} discount={discount} deliveryFee={deliveryFee} total={Math.max(total, 0)}>
          {method === "CASH" && received !== null && total > 0 && <div className={cn(
            "flex justify-between gap-2 rounded-lg px-2.5 py-2 font-semibold",
            received >= total ? "bg-emerald-900/55 text-emerald-200" : "bg-rose-900/60 text-rose-200",
          )}>
            <dt>{received >= total ? "Troco" : "Falta receber"}</dt><dd className="tabular-nums">{money(Math.abs(received - total))}</dd>
          </div>}
        </StoreAmounts>
        <Notification message={state.error} tone="error" trigger={state} />
        <Button type="submit" className="rounded-xl" disabled={saving || !cart.length || discount > subtotal || total <= 0 || (!quoting && (!method || (method === "CASH" && (received ?? 0) < total)))}>
          {saving ? "Salvando…" : reserving ? "Criar pedido e reservar" : quoting ? "Salvar orçamento" : "Concluir venda"}
        </Button>
      </form>
      {sale && !sale.customerLabel && <StoreCustomerPicker dialog={customerDialog} onSelect={setCustomer} />}
    </div>
  );
}
