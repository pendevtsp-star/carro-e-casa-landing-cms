import Link from "next/link";
import { ArrowDownToLine, ClipboardList, Package, PackagePlus, Printer, Search } from "lucide-react";
import type { Prisma } from "@/generated/prisma/client";
import { adminAction, adminNameLink, adminPanel } from "@/components/admin/admin-controls";
import { AdminPage } from "@/components/admin/admin-page";
import { AdminBadge, AdminSectionTitle } from "@/components/admin/admin-visual";
import { FormInput, FormSelect } from "@/components/admin/form-input";
import { SelectStoreLabelPage, StoreLabelCheckbox, StoreLabelSelection } from "@/components/admin/store-label-selection";
import { PhysicalCountForm, StoreStockImport } from "@/components/admin/store-inventory-forms";
import { Button } from "@/components/ui/button";
import { requireCapability } from "@/lib/admin-auth";
import { can } from "@/lib/admin-permissions";
import { stockMovementLabels, storeDateTime } from "@/lib/store-labels";
import { onlineAvailable } from "@/lib/store-stock";
import { prisma } from "@/lib/prisma";

const stockPath = "/admin/operacao/estoque";
const pageSize = 20;

export default async function StockPage({ searchParams }: {
  searchParams: Promise<{ busca?: string; saldo?: string; pagina?: string }>;
}) {
  const user = await requireCapability("manageStock");
  const canEditProducts = can(user, "manageCatalog");
  const { busca, saldo, pagina } = await searchParams;
  const term = typeof busca === "string" ? busca.trim().slice(0, 120) : "";
  const stockFilter = saldo === "sem-contagem" || saldo === "zerado" ? saldo : "";
  const where: Prisma.CatalogProductWhereInput = {
    archivedAt: null, isKit: false,
    ...(stockFilter ? { physicalStock: stockFilter === "sem-contagem" ? null : 0 } : {}),
    ...(term ? { OR: [
      { name: { contains: term, mode: "insensitive" } },
      { code: { contains: term, mode: "insensitive" } }, { barcode: term },
    ] } : {}),
  };
  const count = await prisma.catalogProduct.count({ where });
  const pages = Math.max(1, Math.ceil(count / pageSize));
  const page = /^[1-9]\d{0,5}$/.test(pagina ?? "") ? Math.min(Number(pagina), pages) : 1;
  const [products, movements] = await Promise.all([
    prisma.catalogProduct.findMany({
      where, orderBy: [{ name: "asc" }, { id: "asc" }], skip: (page - 1) * pageSize, take: pageSize,
    }),
    prisma.storeStockMovement.findMany({
      ...(term ? { where: { product: where } } : {}), orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 20,
      include: { product: { select: { code: true, name: true } } },
    }),
  ]);
  function pageUrl(number: number) {
    return stockPath + "?" + new URLSearchParams({ busca: term, saldo: stockFilter, pagina: String(number) });
  }

  return (
    <AdminPage title="Estoque físico" appearance={{ tone: "sky", icon: Package }} description="Confira as unidades da loja. As vendas de balcão e os pedidos online confirmados usam este saldo."
      actions={<>
        {canEditProducts && <Button href="/admin/catalogo/novo" variant="secondary"><PackagePlus className="size-4" aria-hidden /> Cadastrar produto</Button>}
        <Button href="/admin/operacao/entradas" variant="secondary"><PackagePlus className="size-4" aria-hidden /> Receber NF-e</Button>
        <a href={stockPath + "/exportar"} download className={adminAction}><ArrowDownToLine className="size-4" aria-hidden /> Baixar planilha</a>
      </>}>
      <StoreStockImport />
      <section className={adminPanel} aria-labelledby="stock-position">
        <AdminSectionTitle id="stock-position" tone="sky" icon={Package}>Posição de estoque</AdminSectionTitle>
        <form action={stockPath} className="flex flex-wrap items-end gap-2 rounded-xl border border-sky-200 bg-sky-50/70 p-3">
          <FormInput label="Produto, código ou código de barras" name="busca" defaultValue={term} placeholder="Buscar produto" className="min-w-0 flex-1 basis-52" />
          <FormSelect label="Saldo físico" name="saldo" defaultValue={stockFilter} options={[
            { value: "", label: "Todos os saldos" }, { value: "sem-contagem", label: "Sem contagem" }, { value: "zerado", label: "Zerado" },
          ]} />
          <Button type="submit" variant="secondary"><Search className="size-4" aria-hidden /> Buscar</Button>
          {(term || stockFilter) && <Button href={stockPath} variant="secondary">Limpar</Button>}
        </form>
        <StoreLabelSelection operator={user.id}>
        {!products.length ? <p className="rounded-xl border border-dashed border-line p-4 text-sm text-stone-600">Nenhum produto encontrado.</p>
          : <div className="overflow-x-auto">
            <table className="w-full min-w-[36rem] text-left text-sm">
              <thead className="bg-sky-100/70 text-sky-950"><tr>
                <th scope="col" className="px-3 py-2"><SelectStoreLabelPage products={products.map(product => product.id)} /></th>
                <th scope="col" className="p-3">Produto</th><th scope="col" className="p-3">Saldo físico</th>
                <th scope="col" className="p-3">Disponível online</th><th scope="col" className="p-3">Conferência</th></tr></thead>
              <tbody>{products.map(product => <tr key={product.id} className="border-b border-sky-100 align-top hover:bg-sky-50/55 has-checked:bg-sky-50">
                <td className="px-3 py-4"><StoreLabelCheckbox id={product.id} name={product.name} /></td>
                <th scope="row" className="p-3 font-normal">
                  {canEditProducts ? <Link href={"/admin/catalogo/" + product.id} className={adminNameLink}>{product.name}</Link>
                    : <strong>{product.name}</strong>}
                  <span className="mt-0.5 block text-xs text-stone-600">{product.code}{product.barcode ? " · " + product.barcode : ""} · {product.inventoryUnit}</span>
                  <Link href={"/admin/imprimir/etiqueta/" + product.id} className={adminAction + " mt-1 min-h-7 border-sky-200 px-2 py-0.5 text-xs text-sky-950"}><Printer className="size-3.5" aria-hidden /> Imprimir etiqueta</Link>
                </th>
                <td className="p-3 tabular-nums">{product.physicalStock === null
                  ? <AdminBadge tone="amber">Sem contagem</AdminBadge>
                  : <AdminBadge tone={product.physicalStock === 0 ? "rose" : "sky"}>{product.physicalStock}</AdminBadge>}
                  {product.reservedStock > 0 && <p className="mt-1 text-xs font-semibold text-sky-900">{product.reservedStock} reservado(s) · {(product.physicalStock ?? 0) - product.reservedStock} livre(s)</p>}
                </td>
                <td className="p-3 tabular-nums">{product.active
                  ? <AdminBadge tone={onlineAvailable(product) > 0 ? "emerald" : "stone"}>{onlineAvailable(product)}</AdminBadge>
                  : <AdminBadge>Oculto</AdminBadge>}</td>
                <td className="p-2"><PhysicalCountForm product={{ id: product.id, physicalStock: product.physicalStock }} /></td>
              </tr>)}</tbody>
            </table>
          </div>}
        </StoreLabelSelection>
        <nav aria-label="Páginas de estoque" className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <p>{count} {count === 1 ? "produto" : "produtos"} · Página {page} de {pages}</p>
          <div className="flex gap-2">
            {page > 1 && <Button variant="secondary" href={pageUrl(page - 1)}>Anterior</Button>}
            {page < pages && <Button variant="secondary" href={pageUrl(page + 1)}>Próxima</Button>}
          </div>
        </nav>
      </section>
      <section className={adminPanel} aria-labelledby="stock-movements">
        <AdminSectionTitle id="stock-movements" tone="indigo" icon={ClipboardList}>Movimentações recentes</AdminSectionTitle>
        {movements.length === 0 ? <p className="text-sm text-stone-600">As conferências, vendas e devoluções aparecem aqui.</p>
          : <ul className="divide-y divide-line">{movements.map(movement => <li key={movement.id} className="flex flex-wrap items-start justify-between gap-2 py-3">
            <div>
              <p className="font-semibold">{movement.product.name}</p>
              <p className="text-sm text-stone-600">{stockMovementLabels[movement.kind]} · {storeDateTime.format(movement.createdAt)}
                {movement.reference ? " · " + movement.reference : ""}{movement.operator ? " · " + movement.operator : ""}</p>
              {movement.note && <p className="text-sm text-stone-600">{movement.note}</p>}
            </div>
            <p className="flex flex-wrap items-center gap-2 text-sm tabular-nums"><AdminBadge tone={movement.difference > 0 ? "emerald" : movement.difference < 0 ? "rose" : "stone"}>{movement.difference > 0 ? "+" : ""}{movement.difference}</AdminBadge> Saldo {movement.balance}</p>
          </li>)}</ul>}
      </section>
    </AdminPage>
  );
}
