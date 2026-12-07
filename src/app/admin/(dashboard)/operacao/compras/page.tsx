import Link from "next/link";
import { ClipboardList, Plus, Search } from "lucide-react";
import { AdminPage } from "@/components/admin/admin-page";
import { adminNameLink, adminPanel } from "@/components/admin/admin-controls";
import { AdminBadge, AdminSectionTitle } from "@/components/admin/admin-visual";
import { FormInput, FormSelect } from "@/components/admin/form-input";
import { Button } from "@/components/ui/button";
import type { Prisma, StorePurchaseStatus } from "@/generated/prisma/client";
import { requireCapability } from "@/lib/admin-auth";
import { money } from "@/lib/catalog";
import { prisma } from "@/lib/prisma";
import { carriersPath } from "@/lib/store-carriers";
import { displayDay, purchasesPath, suppliersPath } from "@/lib/store-finance";
import { purchaseNumber, purchaseStates } from "@/lib/store-purchases";

export default async function PurchasesPage({ searchParams }: { searchParams: Promise<{ estado?: string; busca?: string; pagina?: string }> }) {
  await requireCapability("manageStore");
  const query = await searchParams;
  const state = Object.keys(purchaseStates).includes(query.estado ?? "") ? query.estado as StorePurchaseStatus : "";
  const term = typeof query.busca === "string" ? query.busca.trim().slice(0, 120) : "";
  const digits = /^(PC-)?\d{1,9}$/i.test(term) ? Number(term.replace(/^PC-/i, "")) : null;
  const where: Prisma.StorePurchaseWhereInput = {
    ...(state ? { status: state } : {}),
    ...(term ? { OR: [{ supplier: { name: { contains: term, mode: "insensitive" } } }, ...(digits !== null ? [{ number: digits }] : [])] } : {}),
  };
  const count = await prisma.storePurchase.count({ where });
  const pages = Math.max(1, Math.ceil(count / 20));
  const page = typeof query.pagina === "string" && /^[1-9]\d{0,5}$/.test(query.pagina) ? Math.min(Number(query.pagina), pages) : 1;
  const purchases = await prisma.storePurchase.findMany({ where, orderBy: { number: "desc" }, take: 20, skip: (page - 1) * 20,
    include: { supplier: { select: { name: true } }, carrier: { select: { name: true } }, lines: { select: { received: true } } } });
  const href = (n: number) => purchasesPath + "?" + new URLSearchParams({ estado: state, busca: term, pagina: String(n) });
  return <AdminPage title="Pedidos de compra" appearance={{ tone: "indigo", icon: ClipboardList }}
    description="Prepare compras para fornecedores e acompanhe o que chegou pelas entradas de mercadoria."
    actions={<><Button href={purchasesPath + "/novo"}><Plus className="size-4" aria-hidden /> Novo pedido</Button><Button href={suppliersPath} variant="secondary">Fornecedores</Button><Button href={carriersPath} variant="secondary">Transportadoras</Button></>}>
    <section className={adminPanel}>
      <AdminSectionTitle tone="indigo" icon={ClipboardList}>Acompanhar pedidos</AdminSectionTitle>
      <form action={purchasesPath} className="flex flex-wrap items-end gap-2">
        <FormInput label="Número ou fornecedor" name="busca" defaultValue={term} className="min-w-0 flex-1 basis-48" />
        <FormSelect label="Situação" name="estado" defaultValue={state} options={[
          { value: "", label: "Todos" }, ...Object.entries(purchaseStates).map(([value, label]) => ({ value, label })),
        ]} />
        <Button type="submit" variant="secondary" className="h-11"><Search className="size-4" aria-hidden /> Aplicar filtros</Button>
      </form>
      {!purchases.length && <p className="text-sm text-stone-700">Nenhum pedido de compra neste recorte.</p>}
      <ul className="grid gap-2">{purchases.map(order => <li key={order.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-100 bg-indigo-50/55 p-3">
        <div className="min-w-0">
          <Link href={purchasesPath + "/" + order.id} className={adminNameLink}>{purchaseNumber(order.number)} · {order.supplier.name}</Link>
          <p className="text-sm text-stone-700">{money(order.total)}{order.expectedOn && " · Previsão " + displayDay(order.expectedOn)}{order.carrier && " · " + order.carrier.name}</p>
        </div>
        <AdminBadge tone={order.status === "RECEIVED" ? "emerald" : order.status === "ORDERED" ? "amber" : "stone"}>
          {order.status === "ORDERED" && order.lines.some(line => line.received) ? "Recebido em parte" : purchaseStates[order.status]}
        </AdminBadge>
      </li>)}</ul>
      <nav className="flex flex-wrap items-center justify-between gap-2 text-sm" aria-label="Páginas de pedidos de compra">
        <span>{count} pedidos · Página {page} de {pages}</span><div className="flex gap-2">
          {page > 1 && <Button href={href(page - 1)} variant="secondary">Anterior</Button>}
          {page < pages && <Button href={href(page + 1)} variant="secondary">Próxima</Button>}
        </div>
      </nav>
    </section>
  </AdminPage>;
}
