import { randomUUID } from "node:crypto";
import { ArrowLeft, Printer, ScanBarcode } from "lucide-react";
import { notFound } from "next/navigation";
import { AdminPage } from "@/components/admin/admin-page";
import { adminPanel } from "@/components/admin/admin-controls";
import { CancelStoreQuote } from "@/components/admin/store-quote-cancel";
import { StoreCounter } from "@/components/admin/store-counter";
import { Button } from "@/components/ui/button";
import { requireCapability } from "@/lib/admin-auth";
import { formatPhone, money } from "@/lib/catalog";
import { prisma } from "@/lib/prisma";
import { saleNumber, storeDateTime } from "@/lib/store-labels";
import { quoteDay, quoteDraft, quoteWhatsapp } from "@/lib/store-quote-view";
import { quoteNumber, quoteStatus } from "@/lib/store-quotes";
import { getStoreReceiptSettings } from "@/lib/store-receipts";

const path = "/admin/operacao/orcamentos";

export default async function QuotePage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ editar?: string; saved?: string }>;
}) {
  await requireCapability("operateCounter");
  const [{ id }, query] = await Promise.all([params, searchParams]);
  if (!/^[a-z0-9]{1,64}$/i.test(id)) notFound();
  const quote = id === "novo" ? null : await prisma.storeQuote.findUnique({
    where: { id }, include: { lines: { orderBy: [{ name: "asc" }, { id: "asc" }] }, sale: { select: { id: true, number: true } } },
  });
  if (!quote && id !== "novo") notFound();

  const back = <Button href={path} variant="secondary"><ArrowLeft className="size-4" aria-hidden /> Orçamentos</Button>;
  if (!quote || (query.editar === "1" && !quote.sale && !quote.canceledAt)) {
    return <AdminPage title={quote ? "Editar " + quoteNumber(quote.number) : "Novo orçamento"}
      description="Adicione os itens e as condições combinadas. O saldo só é baixado ao concluir a venda." actions={back}>
      <StoreCounter mode="quote" requestId={randomUUID()} quote={quote ? quoteDraft(quote) : undefined} />
    </AdminPage>;
  }

  const status = quoteStatus(quote);
  const company = await getStoreReceiptSettings();
  const whatsapp = status === "Em aberto" ? quoteWhatsapp(quote, company.name) : null;
  return <AdminPage title={"Orçamento " + quoteNumber(quote.number)}
    description={status + " · " + storeDateTime.format(quote.createdAt) + " · " + quote.createdBy}
    saved={query.saved === "1"} actions={<>
      {back}
      <Button href={"/admin/imprimir/orcamento/" + id} variant="secondary"><Printer className="size-4" aria-hidden /> Imprimir orçamento</Button>
      {whatsapp && <Button href={whatsapp} variant="secondary">Abrir no WhatsApp</Button>}
      {status === "Em aberto" && <Button href={"/admin/operacao/balcao?orcamento=" + id}><ScanBarcode className="size-4" aria-hidden /> Abrir no balcão</Button>}
      {quote.sale && <Button href={"/admin/imprimir/venda/" + quote.sale.id} variant="secondary">Comprovante {saleNumber(quote.sale.number)}</Button>}
    </>}>
    <section className={adminPanel}>
      <dl className="grid gap-3 text-sm sm:grid-cols-3">
        <div><dt className="font-semibold">Cliente</dt><dd>{quote.customer || "Sem cadastro"}{quote.phone ? " · " + formatPhone(quote.phone) : ""}</dd></div>
        <div><dt className="font-semibold">Validade</dt><dd>{quote.validUntil ? quoteDay(quote.validUntil) : "Não informada"}</dd></div>
        <div><dt className="font-semibold">Condição de pagamento</dt><dd>{quote.paymentNote || "A combinar"}</dd></div>
      </dl>
      <ul className="divide-y divide-line">{quote.lines.map(line => <li key={line.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
        <div><p className="font-semibold">{line.name}</p><p className="text-sm text-stone-600">{line.code} · {line.quantity} × {money(line.unitPrice)}</p></div>
        <strong>{money(line.quantity * line.unitPrice)}</strong>
      </li>)}</ul>
      <dl className="grid gap-1 border-t border-line pt-3 text-sm">
        <div className="flex justify-between"><dt>Subtotal</dt><dd>{money(quote.subtotal)}</dd></div>
        {!!quote.discount && <div className="flex justify-between"><dt>Desconto</dt><dd>− {money(quote.discount)}</dd></div>}
        {!!quote.deliveryFee && <div className="flex justify-between"><dt>Frete</dt><dd>{money(quote.deliveryFee)}</dd></div>}
        <div className="flex justify-between text-lg font-bold"><dt>Total</dt><dd>{money(quote.total)}</dd></div>
      </dl>
      {quote.notes && <p className="whitespace-pre-wrap text-sm"><strong>Observações</strong><br />{quote.notes}</p>}
      {!quote.canceledAt && !quote.sale && <div className="flex flex-wrap items-start gap-2">
        <Button href={path + "/" + id + "?editar=1"} variant="secondary">Editar orçamento</Button>
        <CancelStoreQuote id={id} version={quote.updatedAt.toISOString()} />
      </div>}
    </section>
  </AdminPage>;
}
