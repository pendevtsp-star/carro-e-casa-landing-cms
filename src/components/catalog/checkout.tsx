
"use client";

import Link from "next/link";
import { ArrowRight, ClipboardList, CreditCard, MapPin, MessageCircle, Minus, Plus, QrCode, ShoppingBag, Store, Trash2, Truck, WalletCards } from "lucide-react";
import { useState, useTransition } from "react";
import { checkCatalogCoupon, prepareCatalogOrder } from "@/app/loja/actions";
import { useCatalogCart } from "@/components/catalog/cart-provider";
import { CopyText } from "@/components/catalog/copy-text";
import { CheckoutAddress, emptyAddress } from "@/components/catalog/checkout-address";
import { CheckoutBuyer } from "@/components/catalog/checkout-buyer";
import { CartTotals } from "@/components/catalog/cart-totals";
import { ProductPhoto } from "@/components/catalog/product-photo";
import {
  availableCreditInstallments, deliveryKey, estimatedLeadTime, formatPhone, installmentLabel, maxQuantity, merchandiseTotal, money, orderMessage, orderPaymentLabel, paymentOptions, phoneDigits, unitAmounts,
  type DeliveryZone, type Fulfillment, type FulfillmentTimes, type Payment, type PaymentSettings, type Product, type Quote,
} from "@/lib/catalog";
import { buyerAddressText, buyerSchema, companyMessage, formatCnpj, type Buyer, type Company, type PreviousOrder } from "@/lib/catalog-buyers";
import { couponMinimumMessage, couponSavings, maxCouponCodeLength, normalizeCouponCode, type Coupon } from "@/lib/catalog-coupons";
import { buildWhatsappUrl, cn } from "@/lib/utils";

type CartProduct = Pick<Product, "id" | "slug" | "name" | "imageUrl" | "stock" | "price" | "promotionPrice" | "pixDiscount" | "cardDiscount" | "stackDiscount" | "categoryPaymentRule">;

const inputStyle = "h-11 w-full rounded-lg border border-neutral-300 bg-white px-3 font-normal text-brand-dark";
const panelStyle = "rounded-2xl border border-line bg-white p-4 shadow-sm sm:p-6";
const headingStyle = "flex items-center gap-3 text-balance text-xl font-bold";
const headingIcon = "size-9 shrink-0 rounded-lg bg-brand p-2 text-brand-dark";
const buttonStyle = "inline-flex min-h-11 w-fit items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-dark disabled:cursor-not-allowed disabled:opacity-50";
const actionStyle = cn(buttonStyle, "bg-brand text-brand-dark shadow-sm hover:bg-amber-400");
const secondaryActionStyle = cn(buttonStyle, "border border-line bg-white text-brand-dark hover:border-brand-dark/40 hover:bg-brand/10");
const choiceStyle = "group flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-line bg-white px-2.5 py-1.5 text-sm font-semibold leading-tight hover:border-brand-dark/40 has-checked:border-brand-dark has-checked:bg-brand/15 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand-dark has-disabled:cursor-not-allowed has-disabled:opacity-55";
const choiceIcon = "size-7 shrink-0 rounded-md bg-brand/15 p-1.5 group-has-checked:bg-brand";
const quantityControl = "inline-grid size-11 place-items-center text-brand-dark enabled:hover:bg-brand/15 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-dark disabled:cursor-not-allowed disabled:opacity-40";
const whatsappSendHint = <>No WhatsApp, toque em <strong>Enviar</strong> para a loja receber seu pedido.</>;
const methods = [
  { value: "PIX", label: "Pix", icon: QrCode },
  { value: "DEBIT", label: "Cartão de débito", icon: WalletCards },
  { value: "CREDIT", label: "Cartão de crédito", icon: CreditCard },
] as const;

export function Checkout({ products, settings, zones, storeAddress, recoveryUrl }: {
  products: CartProduct[];
  settings: PaymentSettings & FulfillmentTimes;
  zones: DeliveryZone[];
  storeAddress: string;
  recoveryUrl: string;
}) {
  const { items, setQuantity, ready } = useCatalogCart();
  const options = paymentOptions(settings);
  const [payment, setPayment] = useState<Payment | null>(options.length === 1 ? options[0] : null);
  const [fulfillment, setFulfillment] = useState<Fulfillment>("PICKUP");
  const [installments, setInstallments] = useState(2);
  const [address, setAddress] = useState(emptyAddress);
  const [lookingUpCep, setLookingUpCep] = useState(false);
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [company, setCompany] = useState<Company | null>(null);
  const [remember, setRemember] = useState(false);
  const [couponDraft, setCouponDraft] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<{ coupon: Coupon; phone: string } | null>(null);
  const [couponError, setCouponError] = useState("");
  const [review, setReview] = useState<{ quote: Quote; customer: Buyer; requestId: string; cart: string }>();
  const [prepared, setPrepared] = useState<{ message: string; link: string; code: string }>();
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const signature = JSON.stringify(items);
  const activeReview = review?.cart === signature ? review : undefined;
  const region = fulfillment === "DELIVERY" && address.city.trim() && address.district.trim() && address.state
    ? { city: address.city, district: address.district, state: address.state } : null;
  const zone = region ? zones.find(item => deliveryKey(item) === deliveryKey(region)) : undefined;
  const productMap = new Map(products.map(item => [item.id, item]));
  const unavailable = items.some(item => (productMap.get(item.id)?.stock ?? 0) < item.quantity);
  const estimateForPayment = (method: Payment | null) => items.reduce((sum, item) => {
    const product = productMap.get(item.id);
    if (!product) return sum;
    const { promotion, discount } = unitAmounts(product, settings, method);
    return {
      subtotal: sum.subtotal + product.price * item.quantity,
      promotion: sum.promotion + promotion * item.quantity,
      discount: sum.discount + discount * item.quantity,
    };
  }, { subtotal: 0, promotion: 0, discount: 0 });
  const estimate = estimateForPayment(payment);
  const fee = fulfillment === "PICKUP" ? 0 : zone?.fee ?? null;
  const selectedInstallments = payment === "CARD_INSTALLMENTS" ? installments : null;
  const couponCode = normalizeCouponCode(couponDraft);
  const merchandise = merchandiseTotal(estimate);
  const couponMatchesPhone = appliedCoupon && (!appliedCoupon.coupon.oncePerCustomer || appliedCoupon.phone === phoneDigits(phone));
  const checkedCoupon = couponMatchesPhone ? appliedCoupon.coupon : null;
  const eligibleCoupon = checkedCoupon && merchandise >= checkedCoupon.minimumAmount ? checkedCoupon : null;
  const couponFeedback = couponError || (checkedCoupon && !eligibleCoupon ? couponMinimumMessage(checkedCoupon.minimumAmount) : "");
  const estimatedCouponDiscount = couponSavings(eligibleCoupon, merchandise);
  const parcelMerchandise = payment === "CARD_INSTALLMENTS" ? merchandise : merchandiseTotal(estimateForPayment("CARD_INSTALLMENTS"));
  const parcelCoupon = checkedCoupon && parcelMerchandise >= checkedCoupon.minimumAmount ? checkedCoupon : null;
  const parcelTotal = parcelMerchandise - couponSavings(parcelCoupon, parcelMerchandise) + (fee ?? 0);
  const parcelLimit = availableCreditInstallments(parcelTotal, settings);
  const creditSelected = payment === "CREDIT" || payment === "CARD_INSTALLMENTS";
  const unavailableInstallments = payment === "CARD_INSTALLMENTS" && installments > parcelLimit;
  const estimatedAmounts = {
    ...estimate, couponCode: eligibleCoupon?.code ?? null, couponDiscount: estimatedCouponDiscount,
    fee, fulfillment, payment, installments: selectedInstallments, leadTime: estimatedLeadTime(settings, fulfillment, fee),
    total: fee === null ? null : merchandise - estimatedCouponDiscount + fee,
  };
  const request = { items, fulfillment, payment, installments: selectedInstallments, region, couponCode: couponCode || undefined };

  function changeItemQuantity(id: string, quantity: number) {
    if (setQuantity(id, quantity)) setReview(undefined);
  }

  async function applyCouponCode(code: string) {
    setCouponError("");
    const result = await checkCatalogCoupon(code, phone);
    if (!result.coupon) {
      setAppliedCoupon(null);
      setCouponError(result.error ?? "Não foi possível conferir o cupom.");
      return false;
    }
    setCouponDraft(result.coupon.code);
    setAppliedCoupon({ coupon: result.coupon, phone: phoneDigits(phone) });
    return true;
  }

  function applyCoupon() {
    if (pending) return;
    if (!couponCode) { setCouponError("Digite o código do cupom."); return; }
    startTransition(async () => { await applyCouponCode(couponCode); });
  }

  function restorePreviousOrder(previous: PreviousOrder) {
    setName(previous.buyer.name);
    setPhone(formatPhone(previous.buyer.phone));
    setCompany(previous.buyer.company);
    setAddress(previous.buyer.address ?? emptyAddress);
    setFulfillment(previous.buyer.address ? "DELIVERY" : "PICKUP");
    const previousPayment = previous.payment === "CARD" ? "CREDIT" : previous.payment;
    setPayment(previousPayment && options.includes(previousPayment) ? previousPayment : options.length === 1 ? options[0] : null);
    setInstallments(previous.installments && previous.installments <= settings.maxInstallments ? previous.installments : 2);
    setRemember(true);
    setError("");
  }

  function reviewOrder(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim() || !/^[1-9]\d{9,10}$/.test(phoneDigits(phone))) {
      setError("Informe o nome e um telefone com DDD.");
      return;
    }
    const parsed = buyerSchema.safeParse({
      name, phone, company, remember, address: fulfillment === "DELIVERY" ? address : null,
    });
    if (!parsed.success) {
      const fiscalIssue = parsed.error.issues.find(issue => issue.path.includes("cnpj") || issue.path.includes("email"));
      setError(fiscalIssue?.message ?? "Confira os dados do comprador e da entrega.");
      return;
    }
    setError("");
    startTransition(async () => {
      if (couponCode && !checkedCoupon && !await applyCouponCode(couponCode)) return;
      const response = await prepareCatalogOrder(request, parsed.data);
      if ("error" in response) { setError(response.error ?? "Não foi possível revisar o pedido."); return; }
      setReview({ quote: response.quote, customer: parsed.data, requestId: crypto.randomUUID(), cart: signature });
    });
  }

  function createOrder() {
    if (!activeReview) return;
    setError("");
    startTransition(async () => {
      const response = await prepareCatalogOrder({
        ...request, couponCode: activeReview.quote.couponCode ?? undefined,
        acceptedKey: activeReview.quote.key, requestId: activeReview.requestId,
      }, activeReview.customer);
      if ("error" in response) { setError(response.error ?? "Não foi possível preparar o pedido."); return; }
      if (!("whatsapp" in response) || !response.code) {
        setReview({ ...activeReview, quote: response.quote });
        setError("As condições do pedido mudaram. Confira a revisão abaixo.");
        return;
      }
      const customer = activeReview.customer;
      const message = orderMessage(response.code, response.quote, {
        name: customer.name, phone: formatPhone(customer.phone), address: buyerAddressText(customer.address),
        fiscal: customer.company ? companyMessage(customer.company) : undefined,
      });
      const direct = buildWhatsappUrl(response.whatsapp, message);
      const link = direct.length > 2000 ? buildWhatsappUrl(response.whatsapp).split("?")[0] : direct;
      setPrepared({ message, link, code: response.code });
      if (link === direct) {
        const whatsapp = document.createElement("a");
        whatsapp.href = direct;
        whatsapp.rel = "noreferrer";
        whatsapp.setAttribute("aria-label", "Abrir WhatsApp do pedido");
        whatsapp.hidden = true;
        document.body.append(whatsapp);
        whatsapp.click();
        whatsapp.remove();
      }
    });
  }

  if (!ready) return <p role="status" className="p-5">Carregando carrinho…</p>;

  if (prepared) return (
    <section className={cn(panelStyle, "grid gap-4")} aria-labelledby="pedido-pronto">
      <h2 className={headingStyle} id="pedido-pronto"><ClipboardList className={headingIcon} aria-hidden /> Pedido {prepared.code}</h2>
      <p className="text-pretty text-neutral-700">
        {!prepared.link.includes("?") && "Copie o pedido e cole a mensagem na conversa com a loja. "}
        {whatsappSendHint}
      </p>
      <a href={prepared.link} target="_blank" rel="noopener noreferrer" className={actionStyle}><MessageCircle className="size-4" aria-hidden /> Abrir WhatsApp</a>
      <CopyText value={prepared.message} label="Copiar pedido" />
      <Link href="/loja" className="w-fit text-sm font-bold underline">Voltar à loja</Link>
    </section>
  );

  if (!items.length) return (
    <div className={cn(panelStyle, "grid gap-4")}>
      <p>Seu carrinho está vazio.</p>
      <Link className={actionStyle} href="/loja">Ver Loja <ArrowRight className="size-4" aria-hidden /></Link>
    </div>
  );

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,4fr)_minmax(0,5fr)]">
      <section className={cn(panelStyle, "grid gap-4")} aria-labelledby="cart-items-heading">
        <h2 className={headingStyle} id="cart-items-heading"><ShoppingBag className={headingIcon} aria-hidden /> Seus itens</h2>
        <ul className="divide-y divide-line">
          {items.map(item => {
            const product = productMap.get(item.id);
            const productName = product?.name ?? "item indisponível";
            const quantityLimit = Math.min(product?.stock ?? 0, maxQuantity);
            return (
              <li key={item.id} className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 gap-y-1 py-3.5 xl:grid-cols-[auto_minmax(0,1fr)_auto] xl:items-center">
                <ProductPhoto imageUrl={product?.imageUrl ?? ""} alt="" showDefaultCover width={64} height={64}
                  className="row-span-2 size-16 rounded-lg border border-line object-contain xl:row-span-1" />
                <div className="min-w-0">
                  {product ? <Link className="break-words font-bold hover:underline" href={"/loja/" + product.slug}>{product.name}</Link> : <span>Produto indisponível</span>}
                  {product && <p className="text-sm text-neutral-600 tabular-nums">{item.quantity} × {money(product.promotionPrice ?? product.price)} · {money((product.promotionPrice ?? product.price) * item.quantity)}</p>}
                  {(product?.stock ?? 0) < item.quantity && <p className="text-sm text-red-800">Quantidade indisponível</p>}
                </div>
                <div className="col-start-2 flex flex-wrap items-center gap-2 xl:col-start-auto">
                  <div className="inline-flex items-center overflow-hidden rounded-lg border border-line bg-background">
                    <button type="button" className={quantityControl} aria-label={"Diminuir quantidade de " + productName}
                      disabled={pending || item.quantity <= 1} onClick={() => changeItemQuantity(item.id, item.quantity - 1)}><Minus className="size-4" aria-hidden /></button>
                    <output className="min-w-8 px-1 text-center text-sm font-bold tabular-nums" aria-label={"Quantidade de " + productName}>{item.quantity}</output>
                    <button type="button" className={quantityControl} aria-label={"Aumentar quantidade de " + productName}
                      disabled={pending || item.quantity >= quantityLimit} onClick={() => changeItemQuantity(item.id, item.quantity + 1)}><Plus className="size-4" aria-hidden /></button>
                  </div>
                  <button type="button" disabled={pending} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-neutral-700 hover:bg-red-50 hover:text-red-800 disabled:opacity-50"
                    onClick={() => changeItemQuantity(item.id, 0)}><Trash2 className="size-4" aria-hidden /> Remover<span className="sr-only"> {product?.name}</span></button>
                </div>
              </li>
            );
          })}
        </ul>
        <CartTotals amounts={activeReview?.quote ?? estimatedAmounts} estimated={!activeReview} />
      </section>
      <section className={cn(panelStyle, "bg-background")}>
        {error && <p className="mb-4 rounded-md bg-amber-50 p-3 text-sm text-amber-950" role="alert">{error}</p>}
        {activeReview && (
          <div className="grid gap-4">
            <h2 className={headingStyle}><ClipboardList className={headingIcon} aria-hidden /> Revise seu pedido</h2>
            <p className="text-sm">{orderPaymentLabel(activeReview.quote.payment, activeReview.quote.installments, activeReview.quote.total)}</p>
            {activeReview.quote.minimumInstallment != null && <p className="text-sm text-neutral-700">Parcela mínima de {money(activeReview.quote.minimumInstallment)}.</p>}
            <p className="text-sm text-neutral-700">{buyerAddressText(activeReview.customer.address) ?? "Retirada no balcão"}</p>
            <p className="text-sm text-neutral-700">{activeReview.customer.name} · {formatPhone(activeReview.customer.phone)}</p>
            {activeReview.customer.company && <p className="text-sm font-semibold">
              Nota para {activeReview.customer.company.name} · {formatCnpj(activeReview.customer.company.cnpj)}
            </p>}
            {activeReview.quote.fee === null && <p className="text-sm text-neutral-700">
              Combine o valor do frete e o prazo com a loja pelo WhatsApp antes de confirmar a compra.
            </p>}
            <p className="text-xs text-neutral-700">
              <Link href="/termos-de-uso" target="_blank" rel="noopener noreferrer" className="underline">Condições de compra</Link>
              {" · "}
              <Link href="/privacidade" target="_blank" rel="noopener noreferrer" className="underline">Política de privacidade</Link>
            </p>
            <p id="review-whatsapp-hint" className="text-pretty text-sm text-neutral-700">{whatsappSendHint}</p>
            <div className="flex flex-wrap gap-3">
              <button type="button" disabled={pending} onClick={createOrder} className={actionStyle} aria-describedby="review-whatsapp-hint"><MessageCircle className="size-4" aria-hidden /> {pending ? "Abrindo WhatsApp…" : "Abrir WhatsApp"}</button>
              <button type="button" disabled={pending} onClick={() => setReview(undefined)} className={secondaryActionStyle}>Editar dados</button>
            </div>
          </div>
        )}
          <form className={activeReview ? "hidden" : "grid gap-4"} onSubmit={reviewOrder}>
            <h2 className={headingStyle}><ClipboardList className={headingIcon} aria-hidden /> Dados do pedido</h2>
            <CheckoutBuyer name={name} setName={setName} phone={phone} setPhone={setPhone}
              company={company} setCompany={setCompany} remember={remember} setRemember={setRemember} restore={restorePreviousOrder}
              recoveryUrl={recoveryUrl} onForget={() => {
                setName("");
                setPhone("");
                setCompany(null);
                setAddress(emptyAddress);
                setFulfillment("PICKUP");
                setPayment(options.length === 1 ? options[0] : null);
                setInstallments(2);
              }} />
            <fieldset className="grid grid-cols-2 gap-2">
              <legend className="mb-2 text-sm font-bold">Como deseja receber?</legend>
              <label className={choiceStyle}><input type="radio" name="fulfillment" className="sr-only" checked={fulfillment === "PICKUP"} onChange={() => { setFulfillment("PICKUP"); setLookingUpCep(false); }} />
                <Store className={choiceIcon} aria-hidden /> Retirada no balcão
              </label>
              <label className={choiceStyle}><input type="radio" name="fulfillment" className="sr-only" checked={fulfillment === "DELIVERY"} onChange={() => setFulfillment("DELIVERY")} />
                <Truck className={choiceIcon} aria-hidden /> Entrega
              </label>
            </fieldset>
            {fulfillment === "PICKUP" ? <p className="flex items-start gap-2 text-pretty text-sm text-neutral-700">
              <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden /> {storeAddress}
            </p> : (
              <CheckoutAddress address={address} setAddress={setAddress} zone={zone} onLookup={setLookingUpCep} />
            )}
            {options.length > 0 ? (
              <fieldset className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <legend className="mb-2 text-sm font-bold">Forma de pagamento</legend>
                {methods.filter(method => options.includes(method.value) || (method.value === "CREDIT" && settings.installmentsEnabled))
                  .map(({ value, label, icon: Icon }) => {
                    const selected = value === "CREDIT" ? creditSelected : payment === value;
                    const disabled = value === "CREDIT" && !settings.cardEnabled && parcelLimit < 2;
                    return (
                      <label key={value} className={choiceStyle}>
                        <input name="payment" type="radio" required checked={selected && !disabled} disabled={disabled || pending} className="sr-only"
                          onChange={() => {
                            setPayment(value === "CREDIT" && !settings.cardEnabled ? "CARD_INSTALLMENTS" : value);
                            setInstallments(2);
                            setError("");
                          }} />
                        <Icon className={choiceIcon} aria-hidden />
                        <span>{label}</span>
                      </label>
                    );
                  })}
              </fieldset>
            ) : <p className="text-sm">Pagamento a combinar com a loja.</p>}
            {settings.installmentsEnabled && (creditSelected || (!settings.cardEnabled && parcelLimit < 2)) && (
              <div className="grid gap-2 rounded-lg border border-line bg-brand/10 p-3">
                {creditSelected && (settings.cardEnabled || parcelLimit >= 2) && (
                  <label className="grid gap-1 text-sm font-semibold">Número de parcelas
                    <select className={inputStyle} required disabled={pending} value={payment === "CREDIT" ? "1" : unavailableInstallments ? "" : installments}
                      onChange={event => {
                        const count = Number(event.target.value);
                        setPayment(count === 1 ? "CREDIT" : "CARD_INSTALLMENTS");
                        setInstallments(count);
                        setError("");
                      }}>
                      <option value="" disabled>Selecione</option>
                      {settings.cardEnabled && <option value="1">1× à vista</option>}
                      {Array.from({ length: Math.max(0, parcelLimit - 1) }, (_, index) => index + 2)
                        .map(count => <option key={count} value={count}>{installmentLabel(parcelTotal, count)}</option>)}
                    </select>
                  </label>
                )}
                <p className="text-pretty text-sm text-neutral-700" aria-live="polite">
                  Parcela mínima de {money(settings.minimumInstallment)}.
                  {parcelLimit < 2 && " O valor atual ainda não permite parcelar."}
                  {parcelLimit >= 2 && unavailableInstallments && " Selecione a quantidade de parcelas novamente."}
                  {fee === null && " Valores calculados antes do frete a combinar."}
                </p>
              </div>
            )}
            <fieldset className="grid gap-2">
              <legend className="mb-1 text-sm font-bold">Cupom de desconto</legend>
              <div className="flex flex-wrap items-center gap-2">
                <input aria-label="Código do cupom" className={inputStyle + " min-w-36 flex-1"} value={couponDraft}
                  inputMode="text" autoCapitalize="characters" autoComplete="off" maxLength={maxCouponCodeLength}
                  placeholder="Digite o código" disabled={pending} aria-invalid={Boolean(couponFeedback)}
                  aria-describedby={couponFeedback ? "checkout-coupon-error" : undefined}
                  onChange={event => { setCouponDraft(event.target.value); setAppliedCoupon(null); setCouponError(""); }}
                  onKeyDown={event => {
                    if (event.key === "Enter") { event.preventDefault(); applyCoupon(); }
                  }} />
                {checkedCoupon ? <button type="button" disabled={pending} className={secondaryActionStyle}
                  onClick={() => { setCouponDraft(""); setAppliedCoupon(null); setCouponError(""); }}>Remover cupom</button>
                  : <button type="button" disabled={pending} onClick={applyCoupon} className={secondaryActionStyle}>Aplicar cupom</button>}
              </div>
              {eligibleCoupon && <p role="status" className="text-sm text-green-800">Cupom aplicado.</p>}
              {couponFeedback && <p id="checkout-coupon-error" role="alert" className="text-sm text-red-800">{couponFeedback}</p>}
            </fieldset>
            <div className="flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
              <p id="checkout-whatsapp-hint" className="text-pretty text-sm text-neutral-700">{whatsappSendHint}</p>
              <button type="submit" data-metric-click="review-order" className={cn(actionStyle, "w-full sm:w-auto sm:shrink-0")} aria-describedby="checkout-whatsapp-hint"
                disabled={unavailable || unavailableInstallments || pending || (fulfillment === "DELIVERY" && lookingUpCep)}>
                {pending ? "Conferindo…" : "Revisar pedido"} <ArrowRight className="size-4" aria-hidden />
              </button>
            </div>
          </form>
      </section>
    </div>
  );
}
