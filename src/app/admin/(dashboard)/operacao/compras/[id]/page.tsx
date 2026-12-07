import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { ClipboardList, PackagePlus, Printer, Truck } from "lucide-react";
import { assignPurchaseCarrierAction } from "@/app/admin/operations-contacts-actions";
import { changePurchaseAction } from "@/app/admin/finance-actions";
import { AdminPage } from "@/components/admin/admin-page";
import { adminPanel } from "@/components/admin/admin-controls";
import { AdminBadge, AdminSectionTitle } from "@/components/admin/admin-visual";
import { FinanceOperationForm, FinanceSubmit } from "@/components/admin/finance-operation-form";
import { CarrierSelect } from "@/components/admin/carrier-select";
import { FormInput } from "@/components/admin/form-input";
import { StorePurchaseForm } from "@/components/admin/store-purchase-form";
import { Button } from "@/components/ui/button";
import { requireCapability } from "@/lib/admin-auth";
import { money } from "@/lib/catalog";
import { prisma } from "@/lib/prisma";
import { carriersPath, getActiveCarriers } from "@/lib/store-carriers";
import { accountsPath, dayValue, displayDay, purchasesPath, suppliersPath } from "@/lib/store-finance";
import { purchaseNumber, purchaseStates } from "@/lib/store-purchases";
import { storeDateTime } from "@/lib/store-labels";

export default async function PurchasePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  await requireCapability("manageStore");
  const { id } = await params;
  if (!/^[a-z0-9]{1,64}$/i.test(id)) notFound();
  const [{ saved }, order] = await Promise.all([
    searchParams,
    id === "novo" ? null : prisma.storePurchase.findUnique({ where: { id }, include: {
      supplier: true, carrier: { select: { id: true, name: true, active: true } }, lines: { orderBy: { name: "asc" } }, receipts: { orderBy: { receivedAt: "desc" },
        include: { account: { select: { id: true } } } },
    } }),
  ]);
  if (!order && id !== "novo") notFound();
  const draft = !order || order.status === "DRAFT";
  const [products, suppliers, carriers] = await Promise.all([
    draft ? prisma.catalogProduct.findMany({ where: { archivedAt: null, isKit: false }, orderBy: { name: "asc" },
      select: { id: true, name: true, code: true, pricing: { select: { purchaseCost: true } } } }) : [],
    draft ? prisma.storeSupplier.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }) : [],
    draft || order?.status === "ORDERED" ? getActiveCarriers() : [],
  ]);
  const partial = order?.lines.some(line => line.received > 0) ?? false;
  const editor = draft && (suppliers.length ? <StorePurchaseForm key={order?.updatedAt.toISOString()} products={products} suppliers={suppliers} carriers={carriers} requestId={randomUUID()}
    draft={order ? { id, version: order.updatedAt.toISOString(), supplierId: order.supplierId, carrier: order.carrier,
      expectedOn: order.expectedOn ? dayValue(order.expectedOn) : "", notes: order.notes, lines: order.lines.map(line => ({
        code: products.find(product => product.id === line.productId)?.code ?? line.code, quantity: line.quantity, unitCost: line.unitCost,
      })) } : undefined} /> : <Button href={suppliersPath} className="w-fit">Cadastrar um fornecedor ativo</Button>);
  const hidden = (state: string) => <>
    <input type="hidden" name="id" value={id} /><input type="hidden" name="status" value={state} />
    <input type="hidden" name="version" value={order?.updatedAt.toISOString()} />
  </>;
  return <AdminPage title={order ? "Pedido de compra " + purchaseNumber(order.number) : "Novo pedido de compra"} saved={saved === "1"}
    appearance={{ tone: "indigo", icon: ClipboardList }} description={order ? order.supplier.name : "Selecione os produtos e revise as quantidades antes de enviar ao fornecedor."}
    actions={<>
      <Button href={purchasesPath} variant="secondary">Voltar aos pedidos</Button>
      {order && <Button href={"/admin/imprimir/compra/" + id} variant="secondary"><Printer className="size-4" aria-hidden /> Imprimir pedido</Button>}
      {order?.status === "ORDERED" && <Button href={"/admin/operacao/entradas?compra=" + id}><PackagePlus className="size-4" aria-hidden /> Receber mercadoria</Button>}
    </>}>
    {order && <section className={adminPanel}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <AdminSectionTitle tone="indigo" icon={ClipboardList}>Itens do pedido</AdminSectionTitle>
        <AdminBadge tone={order.status === "RECEIVED" ? "emerald" : order.status === "ORDERED" ? "amber" : "stone"}>
          {partial && order.status === "ORDERED" ? "Recebido em parte" : purchaseStates[order.status]}
        </AdminBadge>
      </div>
      <p className="text-sm text-stone-700">Valor previsto {money(order.total)}{order.expectedOn && " · Previsão " + displayDay(order.expectedOn)}{order.orderedAt && " · Enviado em " + storeDateTime.format(order.orderedAt)}</p>
      <div className="overflow-x-auto"><table className="w-full min-w-[32rem] text-left text-sm">
        <thead className="bg-indigo-50"><tr>{["Produto", "Pedido", "Recebido", "Falta receber", "Custo unitário"].map(label => <th scope="col" className="p-2" key={label}>{label}</th>)}</tr></thead>
        <tbody>{order.lines.map(line => <tr key={line.id} className="border-b border-indigo-100">
          <th scope="row" className="p-2">{line.name}<p className="text-xs font-normal">{line.code}</p></th>
          <td className="p-2">{line.quantity}</td><td className="p-2">{line.received}</td><td className="p-2">{line.quantity - line.received}</td>
          <td className="p-2">{money(line.unitCost)}</td>
        </tr>)}</tbody>
      </table></div>
      {order.carrier && <p className="flex items-center gap-2 text-sm"><Truck className="size-4 text-sky-800" aria-hidden /><strong>Transportadora</strong> {order.carrier.name}{!order.carrier.active && " (inativa)"}</p>}
      {order.notes && <p className="whitespace-pre-wrap text-sm">{order.notes}</p>}
      {order.endReason && <p className="text-sm">Motivo do encerramento: {order.endReason}</p>}
    </section>}
    {draft && <section className={adminPanel}>
      {order ? <details><summary className="cursor-pointer font-semibold">Editar rascunho</summary><div className="mt-3">{editor}</div></details> : editor}
    </section>}
    {order?.status === "ORDERED" && <section className={adminPanel + " border-sky-200 bg-sky-50/60"}>
      <AdminSectionTitle tone="sky" icon={Truck}>Transporte da compra</AdminSectionTitle>
      {carriers.length || order.carrier ? <FinanceOperationForm key={order.updatedAt.toISOString()} action={assignPurchaseCarrierAction}
        className="flex flex-wrap items-end gap-2">
        <input name="id" type="hidden" value={id} />
        <input name="version" type="hidden" value={order.updatedAt.toISOString()} />
        <CarrierSelect carriers={carriers} assigned={order.carrier} className="min-w-0 flex-1 basis-48" />
        <FinanceSubmit secondary>Salvar transportadora</FinanceSubmit>
      </FinanceOperationForm> : <Button href={carriersPath} variant="secondary" className="w-fit">Cadastrar transportadora</Button>}
    </section>}
    {order && (order.status === "DRAFT" || order.status === "ORDERED") && <section className={adminPanel}>
      {order.status === "DRAFT" && <FinanceOperationForm action={changePurchaseAction}>
        {hidden("ORDERED")}
        <p className="text-sm">Compartilhe o pedido com o fornecedor. Depois registre aqui para começar a acompanhar a entrega.</p>
        <FinanceSubmit>Registrar como enviado</FinanceSubmit>
      </FinanceOperationForm>}
      <details><summary className="cursor-pointer font-semibold text-rose-800">{partial ? "Encerrar com diferença" : "Cancelar pedido"}</summary>
        <FinanceOperationForm action={changePurchaseAction} className="mt-3 grid max-w-lg gap-3">
          {hidden(partial ? "CLOSED" : "CANCELED")}
          <FormInput label="Motivo" name="reason" required minLength={3} maxLength={180} />
          <FinanceSubmit secondary>{partial ? "Confirmar encerramento" : "Confirmar cancelamento"}</FinanceSubmit>
        </FinanceOperationForm>
      </details>
    </section>}
    {!!order?.receipts.length && <section className={adminPanel}>
      <AdminSectionTitle tone="emerald" icon={PackagePlus}>Notas recebidas</AdminSectionTitle>
      {order.receipts.map(receipt => <div key={receipt.key} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-emerald-50 p-3 text-sm">
        <span>NF-e {receipt.number} · {money(receipt.total)} · {storeDateTime.format(receipt.receivedAt)}</span>
        {receipt.total > 0 && <Button href={receipt.account ? accountsPath + "/" + receipt.account.id : accountsPath + "?tipo=pagar&nota=" + receipt.key + "#nova-conta"}
          variant="secondary" className="h-9">{receipt.account ? "Ver conta a pagar" : "Criar conta a pagar"}</Button>}
      </div>)}
    </section>}
  </AdminPage>;
}
