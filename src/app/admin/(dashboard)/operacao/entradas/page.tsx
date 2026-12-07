import { ClipboardList, Package, PackagePlus } from "lucide-react";
import { AdminPage } from "@/components/admin/admin-page";
import { adminPanel } from "@/components/admin/admin-controls";
import { AdminSectionTitle } from "@/components/admin/admin-visual";
import { StoreReceivingForm } from "@/components/admin/store-receiving-form";
import { Button } from "@/components/ui/button";
import { requireCapability } from "@/lib/admin-auth";
import { can } from "@/lib/admin-permissions";
import { money } from "@/lib/catalog";
import { prisma } from "@/lib/prisma";
import { accountsPath } from "@/lib/store-finance";
import { purchaseNumber } from "@/lib/store-purchases";
import { storeDateTime } from "@/lib/store-labels";

export default async function GoodsReceiptsPage({ searchParams }: { searchParams: Promise<{ compra?: string }> }) {
  const user = await requireCapability("manageStock");
  const { compra } = await searchParams;
  const canFinance = can(user, "manageStore");
  const [products, recent, orders] = await Promise.all([
    prisma.catalogProduct.findMany({
      where: { archivedAt: null, isKit: false }, orderBy: { name: "asc" },
      select: { code: true, name: true, barcode: true, inventoryUnit: true },
    }),
    prisma.storeGoodsReceipt.findMany({ orderBy: { receivedAt: "desc" }, take: 25,
      select: { key: true, number: true, supplier: true, receivedAt: true, receivedBy: true, total: true, lines: true,
        purchase: { select: { number: true } }, ...(canFinance ? { account: { select: { id: true } } } : {}) } }),
    prisma.storePurchase.findMany({ where: { status: "ORDERED" }, orderBy: { number: "desc" },
      select: { id: true, number: true, supplier: { select: { name: true } } } }),
  ]);
  return <AdminPage title="Entrada de mercadoria" appearance={{ tone: "emerald", icon: PackagePlus }}
    description="Carregue o XML da NF-e e confira quanto chegou antes de dar entrada no estoque físico."
    actions={<Button href="/admin/operacao/estoque" variant="secondary"><Package className="size-4" aria-hidden /> Estoque físico</Button>}>
    <StoreReceivingForm products={products} selected={orders.some(order => order.id === compra) ? compra! : ""}
      purchases={orders.map(order => ({ id: order.id, label: purchaseNumber(order.number) + " · " + order.supplier.name }))} />
    <section className={adminPanel}>
      <AdminSectionTitle icon={ClipboardList} tone="sky">Entradas recentes</AdminSectionTitle>
      {!recent.length && <p className="text-sm text-stone-700">Nenhuma entrada por nota fiscal registrada.</p>}
      {recent.map(entry => <details key={entry.key} className="rounded-lg border border-line p-3">
        <summary className="cursor-pointer"><strong>NF-e {entry.number} · {entry.supplier}</strong> <span className="text-sm text-stone-700">· {money(entry.total)}</span></summary>
        <p className="my-2 text-sm text-stone-700">{storeDateTime.format(entry.receivedAt)} · {entry.receivedBy}</p>
        <p className="break-all text-xs text-stone-700">Chave da nota {entry.key}{entry.purchase && " · " + purchaseNumber(entry.purchase.number)}</p>
        <ul className="mt-2 grid gap-1 text-sm">
          {(entry.lines as { item: number; name: string; quantity: number; unit: string; received: number; receivedUnit: string | null; receivedCost: number | null; productCode: string | null }[]).map(line =>
            <li key={line.item} className="rounded bg-stone-50 p-2"><strong>{line.name}</strong>
              <span className="block">Na nota {line.quantity.toLocaleString("pt-BR")} {line.unit}
                {line.received ? " · Recebido " + line.received + " " + line.receivedUnit + " · " + line.productCode + " · " + money(line.receivedCost ?? 0) + " por unidade" : " · Sem recebimento"}</span></li>)}
        </ul>
        {canFinance && entry.total > 0 && <Button href={entry.account ? accountsPath + "/" + entry.account.id : accountsPath + "?tipo=pagar&nota=" + entry.key + "#nova-conta"}
          className="mt-3 h-10" variant="secondary">{entry.account ? "Ver conta a pagar" : "Criar conta a pagar"}</Button>}
      </details>)}
    </section>
  </AdminPage>;
}
