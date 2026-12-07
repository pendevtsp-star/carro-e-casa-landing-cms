import { ArrowDownToLine, ArrowLeft, ListFilter, Search } from "lucide-react";
import Link from "next/link";
import { AdminPage } from "@/components/admin/admin-page";
import { adminAction, adminNameLink, adminPanel } from "@/components/admin/admin-controls";
import { AdminBadge, AdminSectionTitle } from "@/components/admin/admin-visual";
import { FormInput, FormSelect } from "@/components/admin/form-input";
import { Button } from "@/components/ui/button";
import { requireCapability } from "@/lib/admin-auth";
import { money } from "@/lib/catalog";
import { reportsPath } from "@/lib/store-finance";
import { itemChannels, itemPageSize, itemSalesFilters, itemSalesPath, itemStatuses, storeItemSales } from "@/lib/store-item-sales";
import { storeDateTime } from "@/lib/store-labels";
import { orderPath } from "@/lib/store-quotes";

const columns = ["Pedido ou venda", "Produto", "Cliente e operador", "Situação", "Qtd.", "Preço unit.", "Total do item"];

export default async function ItemSalesPage({ searchParams }: { searchParams: Promise<Record<string, unknown>> }) {
  await requireCapability("manageStore");
  const query = await searchParams;
  const filters = itemSalesFilters(query);
  const page = typeof query.pagina === "string" && /^[1-9]\d{0,5}$/.test(query.pagina) ? Number(query.pagina) : 1;
  const params = new URLSearchParams(filters);
  const href = (next: number) => {
    const values = new URLSearchParams(params);
    values.set("pagina", String(next));
    return itemSalesPath + "?" + values + "#itens";
  };
  const invalidRange = filters.de > filters.ate;
  const rows = await storeItemSales(filters, page);
  return <AdminPage title="Vendas por item" description="Consulte os itens do balcão, dos pedidos internos e da loja online."
    appearance={{ tone: "sky", icon: ListFilter }} actions={<>
      <Button href={reportsPath} variant="secondary"><ArrowLeft className="size-4" aria-hidden /> Relatórios</Button>
      {!invalidRange && <a href={itemSalesPath + "/exportar?" + params} className={adminAction} download><ArrowDownToLine className="size-4" aria-hidden /> Exportar CSV</a>}
    </>}>
    <section className={adminPanel} aria-labelledby="filters-title">
      <AdminSectionTitle id="filters-title" tone="sky" icon={Search}>Filtrar vendas e pedidos</AdminSectionTitle>
      <form action={itemSalesPath} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <FormInput label="Data inicial" type="date" name="de" defaultValue={filters.de} required />
        <FormInput label="Data final" type="date" name="ate" defaultValue={filters.ate} required />
        <FormSelect label="Canal" name="canal" defaultValue={filters.canal} options={[
          { value: "", label: "Todos" }, ...Object.entries(itemChannels).map(([value, label]) => ({ value, label })),
        ]} />
        <FormSelect label="Situação" name="situacao" defaultValue={filters.situacao} options={[
          { value: "", label: "Todas" }, ...Object.entries(itemStatuses).map(([value, { label }]) => ({ value, label })),
        ]} />
        <FormInput label="Produto ou código do item" name="produto" defaultValue={filters.produto} maxLength={120} />
        <FormInput label="Cliente" name="cliente" defaultValue={filters.cliente} maxLength={120} />
        <FormInput label="Número do pedido ou venda" name="codigo" defaultValue={filters.codigo} maxLength={120} />
        <FormInput label="Operador" name="operador" defaultValue={filters.operador} maxLength={120} />
        <div className="flex flex-wrap gap-2 sm:col-span-2 xl:col-span-4">
          <Button type="submit"><Search className="size-4" aria-hidden /> Buscar</Button>
          <Button href={itemSalesPath} variant="secondary">Limpar filtros</Button>
        </div>
      </form>
    </section>
    <section id="itens" className={adminPanel} aria-labelledby="items-title">
      <AdminSectionTitle id="items-title" tone="indigo" icon={ListFilter}>Itens encontrados</AdminSectionTitle>
      {invalidRange ? <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-900">A data final deve ser igual ou posterior à data inicial.</p>
        : rows.length === 0 ? <p className="rounded-xl border border-dashed border-line p-4 text-sm text-stone-600">Nenhum item encontrado no período com esses filtros.</p>
        : <>
          <p className="text-sm text-stone-700">O total do item considera descontos do próprio produto. Descontos do pedido, cupons e frete ficam no registro da venda.</p>
          <div role="region" tabIndex={0} aria-label="Tabela de vendas por item" className="overflow-x-auto rounded-xl border border-indigo-100">
            <table className="w-full min-w-[50rem] text-left text-sm">
              <thead className="bg-indigo-50 text-indigo-950"><tr>{columns.map(label =>
                <th key={label} scope="col" className="p-3">{label}</th>)}</tr></thead>
              <tbody className="divide-y divide-stone-100">
                {rows.slice(0, itemPageSize).map(row => {
                  const status = itemStatuses[row.status];
                  const url = row.channel === "interno" ? orderPath + "/" + row.document
                    : row.channel === "balcao" ? "/admin/imprimir/venda/" + row.document
                    : "/admin/pedidos?" + new URLSearchParams({ busca: row.reference, estado: "todos" });
                  return <tr key={row.channel + ":" + row.id} className="align-top hover:bg-indigo-50/40">
                    <th scope="row" className="p-3 font-normal">
                      <Link href={url} className={adminNameLink}>{row.reference}</Link>
                      {row.saleReference && row.channel === "interno" && <span className="block text-xs">{row.saleReference}</span>}
                      <span className="block text-xs text-stone-700">{itemChannels[row.channel]} · {storeDateTime.format(row.at)}</span>
                    </th>
                    <td className="p-3"><strong>{row.product}</strong><span className="block text-xs text-stone-700">{row.code}</span></td>
                    <td className="p-3">{row.customer ?? "—"}{row.operator && <span className="block text-xs text-stone-700">{row.operator}</span>}</td>
                    <td className="p-3"><AdminBadge tone={status.tone}>{status.label}</AdminBadge></td>
                    <td className="p-3 tabular-nums">{row.quantity}</td>
                    <td className="p-3 whitespace-nowrap tabular-nums">{money(row.price)}</td>
                    <td className="p-3 font-semibold whitespace-nowrap tabular-nums">{money(row.amount)}</td>
                  </tr>;
                })}
              </tbody>
            </table>
          </div>
        </>}
      {!invalidRange && (page > 1 || rows.length > itemPageSize) && <nav aria-label="Páginas de vendas por item" className="flex flex-wrap items-center gap-2">
        {page > 1 && <Button href={href(page - 1)} variant="secondary">Anterior</Button>}
        <span className="text-sm">Página {page}</span>
        {rows.length > itemPageSize && <Button href={href(page + 1)} variant="secondary">Próxima</Button>}
      </nav>}
    </section>
  </AdminPage>;
}
