
import Link from "next/link";
import { advanceOrderAction, cancelOrderAction, confirmOrderAction, recordPaymentAction, registerInvoiceAction, registerOrderAction } from "@/app/admin/catalog-actions";
import { AdminPage } from "@/components/admin/admin-page";
import { CatalogRecoveryLink } from "@/components/admin/catalog-recovery-link";
import { Alert } from "@/components/admin/alert";
import { FormCheckbox, FormInput, FormSelect } from "@/components/admin/form-input";
import { CurrencyInput } from "@/components/catalog/currency-input";
import { CopyText } from "@/components/catalog/copy-text";
import { Button } from "@/components/ui/button";
import { requireCapability } from "@/lib/admin-auth";
import { formatPhone, isOrderProgress, money, nextOrderProgress, orderPaymentLabel, orderProgressLabels, quoteAmounts } from "@/lib/catalog";
import { getSiteSetting } from "@/lib/content";
import { prisma } from "@/lib/prisma";

const states = {
  PENDING: "Aguardando confirmação",
  CONFIRMED: "Confirmado",
  CANCELED: "Cancelado",
};
const queueFilters = [
  ["TO_PREPARE", "A separar"],
  ["READY_FOR_PICKUP", "Prontos para retirada"],
  ["OUT_FOR_DELIVERY", "Em entrega"],
  ["COMPLETED", "Concluídos"],
] as const;
const stageActions = {
  TO_PREPARE: "",
  READY_FOR_PICKUP: "Marcar pronto para retirada",
  OUT_FOR_DELIVERY: "Marcar em entrega",
  COMPLETED: "Concluir pedido",
};
const filters = [
  { value: "", label: "Todos os pedidos" },
  { value: "PENDING", label: states.PENDING },
  { value: "CONFIRMED", label: states.CONFIRMED },
  { value: "CANCELED", label: states.CANCELED },
  { value: "UNREGISTERED", label: "A lançar no sistema da loja" },
  ...queueFilters.map(([value, label]) => ({ value, label })),
];
const paymentFilters = [
  { value: "", label: "Qualquer pagamento" },
  { value: "pending", label: "Pagamento pendente" },
  { value: "received", label: "Pagamento recebido" },
];
const dateFormat = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Maceio" });

export default async function OrdersPage({ searchParams }: {
  searchParams: Promise<{ busca?: string; estado?: string; pagamento?: string; saved?: string; erro?: string }>;
}) {
  await requireCapability("manageOrders");
  const query = await searchParams;
  const code = typeof query.busca === "string" ? query.busca.trim().slice(0, 30).toUpperCase() : "";
  const selected = query.estado;
  const progress = isOrderProgress(selected) ? selected : undefined;
  const payment = query.pagamento === "pending" || query.pagamento === "received" ? query.pagamento : undefined;
  const status = selected === "PENDING" || selected === "CANCELED" ? selected
    : selected === "UNREGISTERED" || selected === "CONFIRMED" || progress || payment ? "CONFIRMED" : undefined;
  const [orders, site] = await Promise.all([
    prisma.catalogOrder.findMany({
      where: {
        status, progress, registered: selected === "UNREGISTERED" ? false : undefined,
        AND: payment === "pending" ? { status: "CONFIRMED", paidAt: null }
          : payment === "received" ? { paidAt: { not: null } } : undefined,
        ...(code ? { code: { contains: code } } : {}),
      },
      orderBy: { createdAt: "desc" }, take: 50,
      omit: { repeatDetails: true, repeatCnpj: true },
      include: { lines: { orderBy: { name: "asc" } }, repeatCustomer: { select: { phone: true } } },
    }),
    getSiteSetting(),
  ]);
  return (
    <AdminPage title="Pedidos" description="Localize os pedidos pelo código recebido no WhatsApp." saved={query.saved === "1"}>
      {query.erro && <Alert tone="warning">{query.erro}</Alert>}
      <section className="grid gap-3 rounded-xl border border-neutral-200 bg-white p-4" aria-label="Fila de separação">
        <h2 className="text-lg font-bold">Fila de separação</h2>
        <nav className="flex flex-wrap items-center gap-2" aria-label="Etapas dos pedidos">
          {queueFilters.map(([value, label]) => (
            <Link key={value} href={"/admin/pedidos?estado=" + value} aria-current={progress === value ? "page" : undefined}
              className={"rounded-md px-3 py-2 text-sm font-semibold " + (progress === value ? "bg-brand-dark text-white" : "bg-neutral-100 text-brand-dark hover:bg-brand/20")}>
              {label}
            </Link>
          ))}
          {progress && <Link href="/admin/pedidos" className="px-2 text-sm underline">Todos os pedidos</Link>}
        </nav>
      </section>
      <form action="/admin/pedidos" className="grid items-end gap-3 rounded-xl border border-neutral-200 bg-white p-4 sm:grid-cols-2 xl:grid-cols-[1fr_1fr_1fr_auto]">
        <FormInput label="Código" name="busca" defaultValue={code} placeholder="CC-…" />
        <FormSelect label="Status" name="estado" defaultValue={selected} options={filters} />
        <FormSelect label="Recebimento do pagamento" name="pagamento" defaultValue={payment} options={paymentFilters} />
        <Button type="submit" variant="secondary">Buscar</Button>
      </form>
      {!orders.length && <Alert>Nenhum pedido encontrado.</Alert>}
      {orders.map(order => {
        const next = order.status === "CONFIRMED" ? nextOrderProgress(order.fulfillment, order.progress) : null;
        return <details key={order.id} open={Boolean(code || progress) || undefined} className="rounded-xl border border-neutral-200 bg-white p-4 sm:p-5">
          <summary className="cursor-pointer font-semibold">
            {order.code} · {states[order.status]}
            {order.status === "CONFIRMED" && <span className="ml-2 inline-block rounded-md bg-brand/15 px-2 py-0.5 text-xs">{orderProgressLabels[order.progress]}</span>}
            {order.status === "CONFIRMED" && (
              <span className={"ml-2 inline-block rounded-md px-2 py-0.5 text-xs " + (order.paidAt ? "bg-green-100 text-green-900" : "bg-amber-100 text-amber-900")}>
                {order.paidAt ? "Pago" : "Pagamento pendente"}
              </span>
            )}
            <span className="text-sm font-normal text-neutral-600"> · {dateFormat.format(order.createdAt)}</span>
          </summary>
          <div className="mt-4 grid gap-4">
            <p className="text-sm">
              {order.fulfillment === "PICKUP" ? "Retirada no balcão" : order.region ? "Entrega · " + order.region : "Entrega"}
              {" · " + orderPaymentLabel(order.payment, order.installments, order.total)}
              {order.status === "CONFIRMED" && (order.registered ? " · Registrado no sistema da loja" : " · A lançar no sistema da loja")}
              {order.status === "CANCELED" && order.registered && " · Registrado na loja — confira o estorno"}
            </p>
            {order.paidAt && <p className="text-sm text-neutral-700">Pagamento registrado em {dateFormat.format(order.paidAt)}{order.status === "CANCELED" ? " · Confira o estorno" : ""}</p>}
            {order.buyerType === "COMPANY" && (
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <p className="rounded-md bg-brand/15 px-2 py-1 font-bold">Compra em nome de empresa</p>
                <p>Nota via {order.invoiceDelivery === "EMAIL" ? "e-mail" : "WhatsApp"}{order.invoiceIssuedAt ? " · Emissão registrada" : ""}</p>
                {order.status === "CONFIRMED" && !order.invoiceIssuedAt && (
                  <form action={registerInvoiceAction}>
                    <input type="hidden" name="id" value={order.id} />
                    <button className="font-semibold underline" type="submit">Marcar nota como emitida</button>
                  </form>
                )}
              </div>
            )}
            <ul className="grid gap-2 text-sm">
              {order.lines.map(line => {
                const parts = Array.isArray(line.components) ? line.components.flatMap(part =>
                  part && typeof part === "object" && !Array.isArray(part) && typeof part.name === "string" && typeof part.quantity === "number"
                    ? [{ name: part.name, quantity: part.quantity }] : []) : [];
                const kit = parts.length > 1 || (parts.length === 1 && (parts[0].name !== line.name || parts[0].quantity !== 1));
                return <li key={line.id}>
                  {line.quantity} × {line.name} ({line.code}) · {money((line.unitPrice - line.promotion - line.discount) * line.quantity)}
                  {kit && <p className="text-neutral-600">{parts.map(part => (part.quantity * line.quantity) + " × " + part.name).join(" · ")}</p>}
                </li>;
              })}
            </ul>
            <p className="whitespace-pre-line text-sm">{quoteAmounts(order).replaceAll("*", "")}</p>
            {order.status !== "CANCELED" && <p className="text-sm">
              <strong>Prazo de {order.fulfillment === "PICKUP" ? "retirada" : "entrega"}</strong>
              {" · " + (order.leadTime ?? (order.status === "PENDING" ? "A combinar com o cliente" : "A consultar na conversa"))}
            </p>}
            {order.status === "PENDING" && (
              <form action={confirmOrderAction} className="grid items-end gap-3 sm:grid-cols-2">
                <input type="hidden" name="id" value={order.id} />
                {order.fee === null && <CurrencyInput label="Frete combinado" name="fee" required />}
                {(order.fee === null || !order.leadTime) && <FormInput label="Prazo combinado" name="leadTime" placeholder="Ex. Amanhã até 14h"
                  help="Confirme o prazo com o cliente no WhatsApp." required />}
                <div className="sm:col-span-2"><Button type="submit">Confirmar e baixar estoque</Button></div>
              </form>
            )}
            {order.status === "CONFIRMED" && (
              <div className="flex flex-wrap items-start gap-3">
                <CopyText label="Copiar confirmação" value={[
                  "*Pedido " + order.code + " confirmado — Carro & Casa*",
                  "*Total* " + money(order.total ?? 0) + " · " + orderPaymentLabel(order.payment, order.installments, order.total),
                  order.fulfillment === "PICKUP" ? "*Retirada no balcão* " + (site.address ?? "") : "*Recebimento* Entrega conforme combinado.",
                  order.leadTime ? "*Prazo* " + order.leadTime : "",
                  "Obrigado pelo pedido!",
                ].filter(Boolean).join("\n\n")} />
                {next && <form action={advanceOrderAction}>
                  <input type="hidden" name="id" value={order.id} />
                  <input type="hidden" name="progress" value={order.progress} />
                  <input type="hidden" name="filter" value={progress ?? ""} />
                  <input type="hidden" name="code" value={code} />
                  <Button type="submit" variant="secondary">{stageActions[next]}</Button>
                </form>}
                <form action={recordPaymentAction}>
                  <input type="hidden" name="id" value={order.id} />
                  <input type="hidden" name="filter" value={progress ?? ""} />
                  <input type="hidden" name="code" value={code} />
                  <input type="hidden" name="paymentStatus" value={order.paidAt ? "pending" : "received"} />
                  <Button type="submit" variant="secondary">{order.paidAt ? "Desfazer baixa de pagamento" : "Marcar como pago"}</Button>
                </form>
                {!order.registered && <form action={registerOrderAction}>
                  <input type="hidden" name="id" value={order.id} />
                  <Button variant="secondary" type="submit">Marcar como registrado na loja</Button>
                </form>}
              </div>
            )}
            {order.status === "CONFIRMED" && order.repeatCustomer && <CatalogRecoveryLink orderId={order.id} phone={formatPhone(order.repeatCustomer.phone)} />}
            {order.status !== "CANCELED" && <form action={cancelOrderAction} className="grid gap-2 border-t border-neutral-200 pt-3">
              <input type="hidden" name="id" value={order.id} />
              {order.status === "CONFIRMED" && <FormCheckbox label="As unidades retornaram ao estoque online" name="restock" />}
              <button type="submit" className="w-fit text-sm font-semibold text-red-800 underline">Cancelar pedido</button>
            </form>}
          </div>
        </details>;
      })}
    </AdminPage>
  );
}
