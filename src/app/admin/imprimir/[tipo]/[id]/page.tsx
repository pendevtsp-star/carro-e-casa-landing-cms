import { ProductBarcode } from "@/components/admin/product-barcode";
import { productLabel } from "@/lib/store-barcode";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { StorePrintControls } from "@/components/admin/store-print-controls";
import { requireCapability } from "@/lib/admin-auth";
import { formatPhone, installmentLabel, money } from "@/lib/catalog";
import { prisma } from "@/lib/prisma";
import { displayDay, purchasesPath } from "@/lib/store-finance";
import { purchaseNumber } from "@/lib/store-purchases";
import { saleNumber, storeDateTime, storePaymentLabels } from "@/lib/store-labels";
import { quoteDay } from "@/lib/store-quote-view";
import { orderPath, quoteNumber, quoteStatus } from "@/lib/store-quotes";
import { getStoreReceiptSettings } from "@/lib/store-receipts";

type Settings = Awaited<ReturnType<typeof getStoreReceiptSettings>>;
type Line = { id: string; name: string; code: string; quantity: number; unitPrice: number };

function Document({ settings, title, subtitle, back, thermal, children }: {
  settings: Settings; title: string; subtitle?: string; back: string; thermal: boolean; children: ReactNode;
}) {
  const printableWidth = settings.paperWidth === 58 ? 52 : 72;
  return <main className="min-h-screen bg-stone-100 p-4 print:min-h-0 print:bg-white print:p-0">
    <style>{thermal ? "@page { size: auto; margin: 0 }" : "@page { size: A4; margin: 12mm }"}</style>
    <StorePrintControls back={back} thermal={thermal} />
    <article style={{ width: thermal ? printableWidth + "mm" : "190mm" }}
      className={"mx-auto max-w-full break-words bg-white p-3 text-black shadow print:p-0 print:shadow-none " + (thermal ? "text-[10pt]" : "text-sm")}>
      <header className="mb-3 border-b border-dashed border-black pb-2 text-center">
        <p className="text-base font-bold">{settings.name}</p>
        {settings.taxNumber && <p className="text-xs">CNPJ {settings.taxNumber}</p>}
        {settings.address && <p className="text-xs">{settings.address}</p>}
        {settings.phone && <p className="text-xs">{settings.phone}</p>}
        <h1 className="mt-2 text-sm font-bold">{title}</h1>
        {subtitle && <p className="text-xs">{subtitle}</p>}
      </header>
      {children}
      {settings.footer && <footer className="mt-3 whitespace-pre-wrap border-t border-dashed border-black pt-2 text-center text-xs">{settings.footer}</footer>}
    </article>
  </main>;
}

function Items({ lines, showCode }: { lines: Line[]; showCode: boolean }) {
  return <ul className="space-y-1.5">{lines.map(line => <li className="break-inside-avoid" key={line.id}>
    <p className="leading-tight"><strong>{line.name}</strong>{showCode && " · " + line.code}</p>
    <p className="flex justify-between gap-2 text-xs tabular-nums">
      <span>{line.quantity} × {money(line.unitPrice)}</span><strong>{money(line.quantity * line.unitPrice)}</strong>
    </p>
  </li>)}</ul>;
}

function Amounts({ subtotal, discount, deliveryFee, total }: { subtotal: number; discount: number; deliveryFee: number; total: number }) {
  return <dl className="mt-3 space-y-1 border-t border-dashed border-black pt-2 tabular-nums">
    <div className="flex justify-between gap-2"><dt>Subtotal</dt><dd>{money(subtotal)}</dd></div>
    {discount > 0 && <div className="flex justify-between gap-2"><dt>Desconto</dt><dd>− {money(discount)}</dd></div>}
    {deliveryFee > 0 && <div className="flex justify-between gap-2"><dt>Frete</dt><dd>{money(deliveryFee)}</dd></div>}
    <div className="flex justify-between gap-2 font-bold"><dt>Total</dt><dd>{money(total)}</dd></div>
  </dl>;
}

export default async function PrintStoreDocument({ params }: { params: Promise<{ tipo: string; id: string }> }) {
  const { tipo, id } = await params;
  if (!/^[a-z0-9]{1,64}$/i.test(id)) notFound();
  if (tipo === "etiqueta") {
    await requireCapability("manageStock");
    const product = await prisma.catalogProduct.findUnique({
      where: { id, archivedAt: null }, select: { id: true, name: true, code: true, barcode: true },
    });
    if (!product) notFound();
    const [settings, label] = await Promise.all([getStoreReceiptSettings(), productLabel(product)]);
    if (!label) notFound();
    return <Document settings={settings} title="Etiqueta do produto" back="/admin/operacao/estoque" thermal>
      <ProductBarcode label={label} />
    </Document>;
  }
  if (tipo === "teste") {
    await requireCapability("manageStore");
    const settings = await getStoreReceiptSettings();
    return <Document settings={settings} title="Teste de impressão" subtitle={"Comprovante não fiscal · " + settings.paperWidth + " mm"}
      back="/admin/operacao/impressao" thermal>
      <Items lines={[{ id: "modelo", name: "Produto de demonstração", code: "MODELO", quantity: 2, unitPrice: 1500 }]} showCode={settings.showCode} />
      <Amounts subtotal={3000} discount={0} deliveryFee={0} total={3000} />
      {settings.showSeller && <p className="mt-2 text-xs">Atendimento de exemplo</p>}
    </Document>;
  }
  if (tipo === "compra") {
    await requireCapability("manageStore");
    const order = await prisma.storePurchase.findUnique({ where: { id }, include: { supplier: true, carrier: { select: { name: true } }, lines: { orderBy: { name: "asc" } } } });
    if (!order) notFound();
    const settings = await getStoreReceiptSettings();
    return <Document settings={settings} title={"Pedido de compra " + purchaseNumber(order.number)} subtitle={order.status === "DRAFT" ? "Rascunho" : storeDateTime.format(order.createdAt)}
      back={purchasesPath + "/" + id} thermal={false}>
      <p>Fornecedor {order.supplier.name}{order.supplier.taxId && " · " + order.supplier.taxId}</p>
      {order.carrier && <p><strong>Transportadora</strong> · {order.carrier.name}</p>}
      {order.expectedOn && <p>Previsão de entrega {displayDay(order.expectedOn)}</p>}
      <div className="mt-3"><Items lines={order.lines.map(line => ({ ...line, unitPrice: line.unitCost }))} showCode /></div>
      <Amounts subtotal={order.total} total={order.total} discount={0} deliveryFee={0} />
      {order.notes && <p className="mt-2 whitespace-pre-wrap">{order.notes}</p>}
    </Document>;
  }
  await requireCapability("operateCounter");
  if (tipo === "orcamento") {
    const quote = await prisma.storeQuote.findUnique({ where: { id }, include: { lines: true, sale: { select: { id: true } } } });
    if (!quote) notFound();
    const settings = await getStoreReceiptSettings();
    return <Document settings={settings} title={(quote.reservedAt ? "Pedido " : "Orçamento ") + quoteNumber(quote.number, quote.reservedAt)}
      subtitle={storeDateTime.format(quote.reservedAt ?? quote.createdAt) + " · " + quoteStatus(quote)}
      back={(quote.reservedAt ? orderPath : "/admin/operacao/orcamentos") + "/" + id} thermal={false}>
      {quote.customer && <p>Cliente {quote.customer}</p>}
      {quote.phone && <p>Telefone {formatPhone(quote.phone)}</p>}
      {quote.validUntil && <p>Válido até {quoteDay(quote.validUntil)}</p>}
      {quote.paymentNote && <p>Pagamento {quote.paymentNote}</p>}
      <div className="mt-3"><Items lines={quote.lines} showCode={settings.showCode} /></div>
      <Amounts {...quote} />
      {quote.notes && <p className="mt-2 whitespace-pre-wrap">{quote.notes}</p>}
    </Document>;
  }
  if (tipo !== "venda") notFound();
  const sale = await prisma.storeSale.findUnique({
    where: { id }, include: { lines: true, quote: { select: { number: true, customer: true, reservedAt: true } } },
  });
  if (!sale) notFound();
  const settings = await getStoreReceiptSettings();
  return <Document settings={settings} title="Comprovante não fiscal" subtitle={saleNumber(sale.number) + " · " + storeDateTime.format(sale.createdAt)}
    back={"/admin/operacao/balcao?venda=" + id} thermal>
    {sale.returnedAt && <p className="mb-2 text-center text-sm font-bold">Venda devolvida</p>}
    {(sale.customerName || sale.quote?.customer) && <p className="text-xs">Cliente {sale.customerName || sale.quote?.customer}</p>}
    {sale.quote && <p className="text-xs">{sale.quote.reservedAt ? "Pedido" : "Orçamento"} {quoteNumber(sale.quote.number, sale.quote.reservedAt)}</p>}
    {settings.showSeller && <p className="mb-2 text-xs">Atendimento {sale.soldBy}</p>}
    <Items lines={sale.lines} showCode={settings.showCode} />
    <Amounts {...sale} />
    <p className="mt-2 text-xs">{storePaymentLabels[sale.payment]}{sale.installments && " · " + installmentLabel(sale.total, sale.installments)}</p>
    {sale.cashReceived !== null && <p className="text-xs">Recebido {money(sale.cashReceived)} · Troco {money(sale.cashReceived - sale.total)}</p>}
  </Document>;
}
