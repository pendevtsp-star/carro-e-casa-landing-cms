
"use client";

import Link from "next/link";
import { CreditCard, QrCode, WalletCards } from "lucide-react";
import { useState, useTransition } from "react";
import { checkCatalogCoupon, prepareCatalogOrder } from "@/app/loja/actions";
import { useCatalogCart } from "@/components/catalog/cart-provider";
import { CopyText } from "@/components/catalog/copy-text";
import { CheckoutAddress, emptyAddress } from "@/components/catalog/checkout-address";
import { CheckoutBuyer } from "@/components/catalog/checkout-buyer";
import { CartTotals } from "@/components/catalog/cart-totals";
import {
  availableCreditInstallments, deliveryKey, estimatedLeadTime, formatPhone, installmentLabel, maxQuantity, merchandiseTotal, money, orderMessage, orderPaymentLabel, paymentOptions, phoneDigits, unitAmounts,
  type DeliveryZone, type Fulfillment, type FulfillmentTimes, type Payment, type PaymentSettings, type Product, type Quote,
} from "@/lib/catalog";
import { buyerAddressText, buyerSchema, companyMessage, formatCnpj, type Buyer, type Company, type PreviousOrder } from "@/lib/catalog-buyers";
import { couponMinimumMessage, couponSavings, maxCouponCodeLength, normalizeCouponCode, type Coupon } from "@/lib/catalog-coupons";
import { buildWhatsappUrl, cn } from "@/lib/utils";

type CartProduct = Pick<Product, "id" | "slug" | "name" | "stock" | "price" | "promotionPrice" | "pixDiscount" | "cardDiscount" | "stackDiscount" | "categoryPaymentRule">;

const inputStyle = "h-11 w-full rounded-md border border-neutral-300 bg-white px-3 font-normal text-brand-dark";
const actionStyle = "inline-flex w-fit items-center rounded-md bg-brand px-4 py-2.5 text-sm font-bold text-brand-dark disabled:opacity-50";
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
    <section className="grid gap-4 rounded-xl border border-neutral-200 bg-white p-6" aria-labelledby="pedido-pronto">
      <h2 className="text-2xl font-extrabold" id="pedido-pronto">Pedido {prepared.code}</h2>
      <p className="text-neutral-700">{prepared.link.includes("?") ? "Abra o WhatsApp e toque em Enviar para a loja receber o pedido." : "Copie o pedido, abra a conversa no WhatsApp e cole a mensagem para enviar."}</p>
      <a href={prepared.link} target="_blank" rel="noopener noreferrer" className={actionStyle}>Abrir WhatsApp</a>
      <CopyText value={prepared.message} label="Copiar pedido" />
      <Link href="/loja" className="w-fit text-sm font-bold underline">Voltar à loja</Link>
    </section>
  );

  if (!items.length) return (
    <div className="grid gap-4 rounded-xl bg-white p-6">
      <p>Seu carrinho está vazio.</p>
      <Link className={actionStyle} href="/loja">Ver Loja</Link>
    </div>
  );

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[1fr_1fr]">
      <section className="grid gap-4 rounded-xl border border-neutral-200 bg-white p-5" aria-labelledby="cart-items-heading">
        <h2 className="text-xl font-bold" id="cart-items-heading">Seus itens</h2>
        <ul className="divide-y divide-neutral-200">
          {items.map(item => {
            const product = productMap.get(item.id);
            return (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
                <div>
                  {product ? <Link className="font-bold hover:underline" href={"/loja/" + product.slug}>{product.name}</Link> : <span>Produto indisponível</span>}
                  {product && <p className="text-sm text-neutral-600">{item.quantity} × {money(product.promotionPrice ?? product.price)} · {money((product.promotionPrice ?? product.price) * item.quantity)}</p>}
                  {(product?.stock ?? 0) < item.quantity && <p className="text-sm text-red-800">Quantidade indisponível</p>}
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-sm">
                    <span className="sr-only">Quantidade de {product?.name ?? "item indisponível"}</span>
                    <input type="number" min={1} max={Math.min(product?.stock ?? 0, maxQuantity)} value={item.quantity}
                      disabled={!product || !product.stock || pending} className="h-9 w-16 rounded-md border border-neutral-300 px-2"
                      onChange={event => {
                        const quantity = event.currentTarget.valueAsNumber;
                        if (Number.isInteger(quantity) && quantity > 0 && quantity <= Math.min(product?.stock ?? 0, maxQuantity)) {
                          setQuantity(item.id, quantity);
                          setReview(undefined);
                        }
                      }} />
                  </label>
                  <button type="button" disabled={pending} className="text-sm underline" onClick={() => { setQuantity(item.id, 0); setReview(undefined); }}>Remover<span className="sr-only"> {product?.name}</span></button>
                </div>
              </li>
            );
          })}
        </ul>
        <CartTotals amounts={activeReview?.quote ?? estimatedAmounts} estimated={!activeReview} />
      </section>
      <section className="rounded-xl border border-neutral-200 bg-white p-5">
        {error && <p className="mb-4 rounded-md bg-amber-50 p-3 text-sm text-amber-950" role="alert">{error}</p>}
        {activeReview && (
          <div className="grid gap-4">
            <h2 className="text-xl font-bold">Revise seu pedido</h2>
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
            <div className="flex flex-wrap gap-3">
              <button type="button" disabled={pending} onClick={createOrder} className={actionStyle}>{pending ? "Abrindo WhatsApp…" : "Abrir WhatsApp"}</button>
              <button type="button" disabled={pending} onClick={() => setReview(undefined)} className="text-sm font-bold underline">Editar dados</button>
            </div>
          </div>
        )}
          <form className={activeReview ? "hidden" : "grid gap-4"} onSubmit={reviewOrder}>
            <h2 className="text-xl font-bold">Dados do pedido</h2>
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
            <fieldset className="grid gap-2">
              <legend className="mb-1 text-sm font-bold">Como deseja receber?</legend>
              <label className="flex gap-2 text-sm"><input type="radio" name="fulfillment" checked={fulfillment === "PICKUP"} onChange={() => { setFulfillment("PICKUP"); setLookingUpCep(false); }} /> Retirada no balcão</label>
              <label className="flex gap-2 text-sm"><input type="radio" name="fulfillment" checked={fulfillment === "DELIVERY"} onChange={() => setFulfillment("DELIVERY")} /> Entrega</label>
            </fieldset>
            {fulfillment === "PICKUP" ? <p className="text-sm text-neutral-700">{storeAddress}</p> : (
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
                      <label key={value} className={cn("flex min-h-14 items-center gap-3 rounded-lg border px-3 py-2.5 text-sm font-semibold focus-within:ring-2 focus-within:ring-brand sm:min-h-24 sm:flex-col sm:items-start sm:gap-2",
                        selected && !disabled ? "border-brand-dark bg-brand/15 text-brand-dark" : "border-neutral-300 bg-white text-brand-dark",
                        disabled ? "cursor-not-allowed opacity-55" : "cursor-pointer hover:border-brand-dark")}>
                        <input name="payment" type="radio" required checked={selected && !disabled} disabled={disabled || pending} className="sr-only"
                          onChange={() => {
                            setPayment(value === "CREDIT" && !settings.cardEnabled ? "CARD_INSTALLMENTS" : value);
                            setInstallments(2);
                            setError("");
                          }} />
                        <Icon className="size-5 shrink-0" aria-hidden />
                        <span>{label}</span>
                      </label>
                    );
                  })}
              </fieldset>
            ) : <p className="text-sm">Pagamento a combinar com a loja.</p>}
            {settings.installmentsEnabled && (creditSelected || (!settings.cardEnabled && parcelLimit < 2)) && (
              <div className="grid gap-2 rounded-lg border border-neutral-200 bg-neutral-50 p-3">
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
                <p className="text-sm text-neutral-700" aria-live="polite">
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
                {checkedCoupon ? <button type="button" disabled={pending} className="text-sm font-bold underline"
                  onClick={() => { setCouponDraft(""); setAppliedCoupon(null); setCouponError(""); }}>Remover cupom</button>
                  : <button type="button" disabled={pending} onClick={applyCoupon} className={actionStyle}>Aplicar cupom</button>}
              </div>
              {eligibleCoupon && <p role="status" className="text-sm text-green-800">Cupom aplicado.</p>}
              {couponFeedback && <p id="checkout-coupon-error" role="alert" className="text-sm text-red-800">{couponFeedback}</p>}
            </fieldset>
            <button className={actionStyle} disabled={unavailable || unavailableInstallments || pending || (fulfillment === "DELIVERY" && lookingUpCep)}>{pending ? "Conferindo…" : "Revisar pedido"}</button>
          </form>
      </section>
    </div>
  );
}
