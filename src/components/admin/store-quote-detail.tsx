import { randomUUID } from "node:crypto";
import { ArrowLeft, CalendarDays, ClipboardList, CreditCard, FileText, MessageCircle, Pencil, Printer, ReceiptText, ScanBarcode, ShoppingBasket, UserRound } from "lucide-react";
import { notFound, redirect } from "next/navigation";
import { AdminPage } from "@/components/admin/admin-page";
import { AdminSectionTitle, adminTones } from "@/components/admin/admin-visual";
import { StoreAmounts } from "@/components/admin/store-amounts";
import { StoreQuoteStatus } from "@/components/admin/store-quote-status";
import { cn } from "@/lib/utils";
import { adminPanel } from "@/components/admin/admin-controls";
import { CancelStoreQuote, ReserveStoreQuote } from "@/components/admin/store-quote-cancel";
import { StoreCounter } from "@/components/admin/store-counter";
import { Button } from "@/components/ui/button";
import { requireCapability } from "@/lib/admin-auth";
import { formatPhone, money } from "@/lib/catalog";
import { prisma } from "@/lib/prisma";
import { saleNumber, storeDateTime } from "@/lib/store-labels";
import { quoteDay, quoteDraft, quoteWhatsapp } from "@/lib/store-quote-view";
import { orderPath, quoteNumber, quoteStatus } from "@/lib/store-quotes";
import { getStoreReceiptSettings } from "@/lib/store-receipts";

const quotePath = "/admin/operacao/orcamentos";

export type QuoteDetailProps = {
  params: Promise<{ id: string }>; searchParams: Promise<{ editar?: string; saved?: string }>;
};

export async function StoreQuoteDetail({ params, searchParams, orders = false }: QuoteDetailProps & { orders?: boolean }) {
  await requireCapability("operateCounter");
  const [{ id }, query] = await Promise.all([params, searchParams]);
  if (!/^[a-z0-9]{1,64}$/i.test(id)) notFound();
  const quote = id === "novo" ? null : await prisma.storeQuote.findUnique({
    where: { id }, include: { lines: { orderBy: [{ name: "asc" }, { id: "asc" }] }, sale: { select: { id: true, number: true } } },
  });
  if (!quote && id !== "novo") notFound();

  if (quote && Boolean(quote.reservedAt) !== orders) redirect((quote.reservedAt ? orderPath : quotePath) + "/" + id);
  const path = orders ? orderPath : quotePath;
  const back = <Button href={path} variant="secondary"><ArrowLeft className="size-4" aria-hidden /> {orders ? "Pedidos de venda" : "Orçamentos"}</Button>;
  if (!quote && orders) {
    return <AdminPage title="Novo pedido de venda" appearance={{ tone: "sky", icon: ClipboardList }}
      description="A reserva é feita ao salvar e dura até a conclusão ou o cancelamento do pedido." actions={back}>
      <StoreCounter mode="order" requestId={randomUUID()} />
    </AdminPage>;
  }
  if (!quote || (!orders && query.editar === "1" && !quote.sale && !quote.canceledAt)) {
    return <AdminPage title={quote ? "Editar " + quoteNumber(quote.number) : "Novo orçamento"} appearance={{ tone: "indigo", icon: FileText }}
      description="Adicione os itens e as condições combinadas. O saldo só é baixado ao concluir a venda." actions={back}>
      <StoreCounter mode="quote" requestId={randomUUID()} quote={quote ? quoteDraft(quote) : undefined} />
    </AdminPage>;
  }

  const status = quoteStatus(quote);
  const whatsapp = status === "Em aberto" && quote.phone ? quoteWhatsapp(quote, (await getStoreReceiptSettings()).name) : null;
  const label = orders ? "pedido" : "orçamento";
  return <AdminPage title={(orders ? "Pedido " : "Orçamento ") + quoteNumber(quote.number, quote.reservedAt)}
    appearance={orders ? { tone: "sky", icon: ClipboardList } : { tone: "indigo", icon: FileText }}
    description={storeDateTime.format(quote.reservedAt ?? quote.createdAt) + " · " + quote.createdBy}
    saved={query.saved === "1"} actions={<>
      {back}
      <Button href={"/admin/imprimir/orcamento/" + id} variant="secondary"><Printer className="size-4" aria-hidden /> Imprimir {label}</Button>
      {whatsapp && <Button href={whatsapp} variant="secondary" className="border-emerald-200 bg-emerald-50 text-emerald-950 hover:bg-emerald-100"><MessageCircle className="size-4" aria-hidden /> Abrir no WhatsApp</Button>}
      {status === "Em aberto" && <Button href={"/admin/operacao/balcao?orcamento=" + id} variant="secondary"><ScanBarcode className="size-4" aria-hidden /> Abrir no balcão</Button>}
      {status === "Em aberto" && <ReserveStoreQuote id={id} version={quote.updatedAt.toISOString()} />}
      {status === "Reservado" && <Button href={"/admin/operacao/balcao?orcamento=" + id}><ScanBarcode className="size-4" aria-hidden /> Concluir no balcão</Button>}
      {quote.sale && <Button href={"/admin/imprimir/venda/" + quote.sale.id} variant="secondary">Comprovante {saleNumber(quote.sale.number)}</Button>}
    </>}>
    <div className="grid min-w-0 items-start gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(16rem,1fr)]">
      <section className={adminPanel} aria-labelledby="quote-items">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <AdminSectionTitle id="quote-items" icon={ShoppingBasket} tone={orders ? "sky" : "indigo"}>Itens do {label}</AdminSectionTitle>
          <StoreQuoteStatus status={status} />
        </div>
        <dl className="grid gap-2 sm:grid-cols-3">
          <div className={cn("min-w-0 rounded-xl border px-3 py-3", adminTones.sky.surface)}>
            <dt className="flex items-center gap-1.5 text-sm font-semibold text-sky-950"><UserRound className="size-4 shrink-0" aria-hidden /> Cliente</dt>
            <dd className="mt-1 break-words text-sm font-medium">{quote.customer || "Sem cadastro"}</dd>
            {quote.phone && <dd className="text-xs text-sky-950">{formatPhone(quote.phone)}</dd>}
          </div>
          {!orders && <div className={cn("min-w-0 rounded-xl border px-3 py-3", adminTones.amber.surface)}>
            <dt className="flex items-center gap-1.5 text-sm font-semibold text-amber-950"><CalendarDays className="size-4 shrink-0" aria-hidden /> Validade</dt>
            <dd className="mt-1 break-words text-sm font-medium">{quote.validUntil ? quoteDay(quote.validUntil) : "Não informada"}</dd>
          </div>}
          <div className={cn("min-w-0 rounded-xl border px-3 py-3", adminTones.emerald.surface)}>
            <dt className="flex items-center gap-1.5 text-sm font-semibold text-emerald-950"><CreditCard className="size-4 shrink-0" aria-hidden /> Condição de pagamento</dt>
            <dd className="mt-1 break-words text-sm font-medium">{quote.paymentNote || "A combinar"}</dd>
          </div>
        </dl>
        <ul className="grid gap-2">{quote.lines.map(line => <li key={line.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-xl border border-indigo-100 bg-indigo-50/45 px-3 py-3 sm:px-4">
          <div className="min-w-0 flex-1 basis-40">
            <p className="break-words font-semibold text-brand-dark">{line.name}</p>
            <p className="mt-1 flex flex-wrap items-center gap-1.5 text-sm text-stone-700">
              <span className="rounded-md bg-indigo-100 px-1.5 py-0.5 text-xs font-semibold text-indigo-950">{line.code}</span>
              <span>{line.quantity} × {money(line.unitPrice)}</span>
            </p>
          </div>
          <strong className="ml-auto text-base text-brand-dark tabular-nums">{money(line.quantity * line.unitPrice)}</strong>
        </li>)}</ul>
        {quote.notes && <p className="rounded-xl border border-stone-200 bg-stone-50 px-3 py-3 text-sm whitespace-pre-wrap"><strong>Observações</strong><br />{quote.notes}</p>}
      </section>
      <section className={cn(adminPanel, adminTones.amber.surface)} aria-labelledby="quote-total">
        <AdminSectionTitle id="quote-total" icon={ReceiptText} tone="amber">Resumo do {label}</AdminSectionTitle>
        <StoreAmounts subtotal={quote.subtotal} discount={quote.discount} deliveryFee={quote.deliveryFee} total={quote.total} />
        {!quote.canceledAt && !quote.sale && <div className="flex flex-wrap items-start gap-2">
          {!orders && <Button href={path + "/" + id + "?editar=1"} variant="secondary" className="h-10 rounded-lg"><Pencil className="size-4" aria-hidden /> Editar orçamento</Button>}
          <CancelStoreQuote key={quote.updatedAt.toISOString()} id={id} version={quote.updatedAt.toISOString()} order={orders} />
        </div>}
      </section>
    </div>
  </AdminPage>;
}
