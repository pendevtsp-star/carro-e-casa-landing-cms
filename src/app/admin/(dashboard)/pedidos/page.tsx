
import Link from "next/link";
import { BadgeCheck, ChevronDown, CircleCheck, CircleDollarSign, CircleX, Clock3, PackageCheck, Store, Truck } from "lucide-react";
import { assignDeliveryCarrierAction } from "@/app/admin/operations-contacts-actions";
import { advanceOrderAction, cancelOrderAction, confirmOrderAction, recordPaymentAction, registerInvoiceAction, registerOrderAction } from "@/app/admin/catalog-actions";
import { AdminPage } from "@/components/admin/admin-page";
import { adminAction, adminDangerAction, adminPanel } from "@/components/admin/admin-controls";
import { CarrierSelect } from "@/components/admin/carrier-select";
import { FinanceOperationForm, FinanceSubmit } from "@/components/admin/finance-operation-form";
import { CatalogRecoveryLink } from "@/components/admin/catalog-recovery-link";
import { Alert } from "@/components/admin/alert";
import { FormCheckbox, FormInput, FormSelect } from "@/components/admin/form-input";
import { CurrencyInput } from "@/components/catalog/currency-input";
import { CopyText } from "@/components/catalog/copy-text";
import { Button } from "@/components/ui/button";
import { requireCapability } from "@/lib/admin-auth";
import { can } from "@/lib/admin-permissions";
import { carriersPath, getActiveCarriers } from "@/lib/store-carriers";
import { formatPhone, isOrderProgress, money, nextOrderProgress, orderPaymentLabel, quoteAmounts } from "@/lib/catalog";
import { getSiteSetting } from "@/lib/content";
import { prisma } from "@/lib/prisma";
import { cn } from "@/lib/utils";

const stages = {
  PENDING: { label: "Aguardando confirmação", icon: Clock3, tone: "bg-amber-100 text-amber-950", edge: "border-l-amber-500" },
  TO_PREPARE: { label: "Aceito · A separar", icon: PackageCheck, tone: "bg-sky-100 text-sky-950", edge: "border-l-sky-600" },
  READY_FOR_PICKUP: { label: "Pronto para retirada", icon: Store, tone: "bg-indigo-100 text-indigo-950", edge: "border-l-indigo-500" },
  OUT_FOR_DELIVERY: { label: "Em entrega", icon: Truck, tone: "bg-violet-100 text-violet-950", edge: "border-l-violet-500" },
  DELIVERED: { label: "Entregue", icon: BadgeCheck, tone: "bg-emerald-100 text-emerald-950", edge: "border-l-emerald-600" },
  PICKED_UP: { label: "Retirado", icon: CircleCheck, tone: "bg-teal-100 text-teal-950", edge: "border-l-teal-600" },
  COMPLETED: { label: "Concluídos", icon: CircleCheck, tone: "bg-emerald-100 text-emerald-950", edge: "border-l-emerald-600" },
  CANCELED: { label: "Cancelado", icon: CircleX, tone: "bg-red-100 text-red-950", edge: "border-l-red-600" },
};
const queueFilters = ["PENDING", "TO_PREPARE", "READY_FOR_PICKUP", "OUT_FOR_DELIVERY", "DELIVERED", "PICKED_UP", "COMPLETED", "CANCELED"] as const;
const stageActions = {
  TO_PREPARE: "",
  READY_FOR_PICKUP: "Marcar pronto para retirada",
  OUT_FOR_DELIVERY: "Marcar em entrega",
  COMPLETED: "Concluir pedido",
};
const filters = [
  { value: "", label: "Todos os pedidos" },
  { value: "CONFIRMED", label: "Todos os confirmados" },
  { value: "UNREGISTERED", label: "A lançar no sistema da loja" },
  ...queueFilters.map(value => ({ value, label: stages[value].label })),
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
  const user = await requireCapability("manageOrders");
  const canManageCarriers = can(user, "manageStore");
  const query = await searchParams;
  const code = typeof query.busca === "string" ? query.busca.trim().slice(0, 30).toUpperCase() : "";
  const selected = query.estado;
  const completedFulfillment = selected === "DELIVERED" ? "DELIVERY" : selected === "PICKED_UP" ? "PICKUP" : undefined;
  const progress = completedFulfillment ? "COMPLETED" : isOrderProgress(selected) ? selected : undefined;
  const payment = query.pagamento === "pending" || query.pagamento === "received" ? query.pagamento : undefined;
  const status = selected === "PENDING" || selected === "CANCELED" ? selected
    : selected === "UNREGISTERED" || selected === "CONFIRMED" || progress || payment ? "CONFIRMED" : undefined;
  const [orders, site, carriers] = await Promise.all([
    prisma.catalogOrder.findMany({
      where: {
        status, progress, fulfillment: completedFulfillment, registered: selected === "UNREGISTERED" ? false : undefined,
        AND: payment === "pending" ? { status: "CONFIRMED", paidAt: null }
          : payment === "received" ? { paidAt: { not: null } } : undefined,
        ...(code ? { code: { contains: code } } : {}),
      },
      orderBy: { createdAt: "desc" }, take: 50,
      omit: { repeatDetails: true, repeatCnpj: true },
      include: { lines: { orderBy: { name: "asc" } }, repeatCustomer: { select: { phone: true } }, carrier: { select: { id: true, name: true, active: true } } },
    }),
    getSiteSetting(),
    getActiveCarriers(),
  ]);
  return (
    <AdminPage title="Pedidos online" description="Confirme os pedidos do WhatsApp e acompanhe o pagamento e a entrega." saved={query.saved === "1"}
      actions={canManageCarriers && <Button href={carriersPath} variant="secondary"><Truck className="size-4" aria-hidden /> Transportadoras</Button>}>
      <section className={adminPanel} aria-label="Etapas dos pedidos">
        <h2 className="text-lg font-bold">Etapas dos pedidos</h2>
        <nav className="flex flex-wrap items-center gap-2" aria-label="Etapas dos pedidos">
          {queueFilters.map(value => {
            const { label, icon: Icon, tone } = stages[value];
            return <Link key={value} href={"/admin/pedidos?estado=" + value} aria-current={selected === value ? "page" : undefined}
              className={cn("inline-flex min-h-10 items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold hover:ring-1 hover:ring-current",
                tone, selected === value && "ring-2 ring-current")}>
              <Icon className="size-4" aria-hidden />{label}
            </Link>;
          })}
          {selected && <Link href="/admin/pedidos" className={adminAction}>Todos os pedidos</Link>}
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
        const stage = order.status !== "CONFIRMED" ? order.status
          : order.progress === "COMPLETED" ? (order.fulfillment === "DELIVERY" ? "DELIVERED" : "PICKED_UP") : order.progress;
        const { label, icon: StatusIcon, tone, edge } = stages[stage];
        return <details key={order.id} open={Boolean(code || progress) || undefined}
          className={cn("group rounded-xl border border-l-4 border-neutral-200 bg-white p-4 sm:p-5", edge)}>
          <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-2 font-semibold [&::-webkit-details-marker]:hidden">
            <span className="text-sm tabular-nums">{order.code}</span>
            <span className={cn("inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs", tone)}>
              <StatusIcon className="size-4" aria-hidden />{label}
            </span>
            {order.status === "CONFIRMED" && (
              <span className={cn("inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs", order.paidAt ? "bg-emerald-50 text-emerald-900" : "bg-neutral-100 text-neutral-800")}>
                <CircleDollarSign className="size-3.5" aria-hidden />
                {order.paidAt ? "Pago" : "Pagamento pendente"}
              </span>
            )}
            {order.carrier && <span className="inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2 py-1 text-xs text-sky-950"><Truck className="size-3.5" aria-hidden />{order.carrier.name}</span>}
            <time className="ml-auto text-sm font-normal tabular-nums text-neutral-600" dateTime={order.createdAt.toISOString()}>{dateFormat.format(order.createdAt)}</time>
            <ChevronDown className="size-4 shrink-0 text-neutral-600 group-open:rotate-180" aria-hidden />
          </summary>
          <div className="mt-4 grid gap-4">
            <p className="text-sm">
              {order.fulfillment === "PICKUP" ? "Retirada no balcão" : order.region ? "Entrega · " + order.region : "Entrega"}
              {" · " + orderPaymentLabel(order.payment, order.installments, order.total)}
              {order.minimumInstallment != null && (" · Parcela mínima de " + money(order.minimumInstallment))}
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
                    <button className={adminAction} type="submit">Marcar nota como emitida</button>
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
            {order.fulfillment === "DELIVERY" && order.status !== "CANCELED" && order.progress !== "COMPLETED" &&
              <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-3">
                {carriers.length || order.carrier ? <FinanceOperationForm key={order.carrierId ?? "avulsa"} action={assignDeliveryCarrierAction} className="flex flex-wrap items-end gap-2">
                  <input name="id" type="hidden" value={order.id} />
                  <input name="previousCarrierId" type="hidden" value={order.carrierId ?? ""} />
                  <CarrierSelect carriers={carriers} assigned={order.carrier} className="min-w-0 flex-1 basis-48" />
                  <FinanceSubmit secondary>Salvar transportadora</FinanceSubmit>
                </FinanceOperationForm> : <p className="text-sm text-sky-950">Nenhuma transportadora ativa para vincular.</p>}
              </div>}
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
                <CopyText notification label="Copiar confirmação" value={[
                  "*Pedido " + order.code + " confirmado — Carro & Casa*",
                  "*Total* " + money(order.total ?? 0) + " · " + orderPaymentLabel(order.payment, order.installments, order.total),
                  order.minimumInstallment != null ? "*Parcela mínima* " + money(order.minimumInstallment) : "",
                  order.fulfillment === "PICKUP" ? "*Retirada no balcão* " + (site.address ?? "") : "*Recebimento* Entrega conforme combinado.",
                  order.leadTime ? "*Prazo* " + order.leadTime : "",
                  "Obrigado pelo pedido!",
                ].filter(Boolean).join("\n\n")} />
                {next && <form action={advanceOrderAction}>
                  <input type="hidden" name="id" value={order.id} />
                  <input type="hidden" name="progress" value={order.progress} />
                  <input type="hidden" name="filter" value={progress ?? ""} />
                  <input type="hidden" name="code" value={code} />
                  <Button type="submit" variant="secondary">{next === "COMPLETED"
                    ? order.fulfillment === "DELIVERY" ? "Marcar como entregue" : "Marcar como retirado"
                    : stageActions[next]}</Button>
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
              <button type="submit" className={adminDangerAction}>Cancelar pedido</button>
            </form>}
          </div>
        </details>;
      })}
    </AdminPage>
  );
}
