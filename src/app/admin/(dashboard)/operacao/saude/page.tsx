import Link from "next/link";
import { Activity, AlertTriangle, ArrowDownToLine, CalendarDays, ChartNoAxesCombined, Package, ScanBarcode, ShoppingBag, Wallet } from "lucide-react";
import { AdminPage } from "@/components/admin/admin-page";
import { adminAction, adminNameLink, adminPanel } from "@/components/admin/admin-controls";
import { AdminMeasure, AdminSectionTitle } from "@/components/admin/admin-visual";
import { FormInput, FormSelect } from "@/components/admin/form-input";
import { StoreProductRankings, StoreSalesChart } from "@/components/admin/store-health-charts";
import { Button } from "@/components/ui/button";
import { requireCapability } from "@/lib/admin-auth";
import { money } from "@/lib/catalog";
import { prisma } from "@/lib/prisma";
import { healthFilters, healthPath, storeHealth } from "@/lib/store-health";
import { storeDateTime } from "@/lib/store-labels";

export default async function HealthPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireCapability("manageStore");
  const filters = healthFilters(await searchParams);
  const [data, categories] = await Promise.all([
    storeHealth(filters), prisma.catalogCategory.findMany({ select: { name: true }, orderBy: { name: "asc" } }),
  ]);
  const base = new URLSearchParams({ mes: filters.month, canal: filters.channel, categoria: filters.category, saldo: String(filters.limit), dias: String(filters.days) });
  const exportUrl = (tipo: string) => healthPath + "/exportar?" + new URLSearchParams([...base, ["tipo", tipo]]);
  const unsold = data.products.filter(item => item.quantity === 0);
  return <AdminPage title="Saúde da loja" appearance={{ tone: "indigo", icon: Activity }}
    description="Acompanhe as vendas do mês, compare o desempenho dos produtos e veja quais itens do estoque exigem atenção."
    actions={<Button href="/admin/operacao/balcao" variant="secondary"><ScanBarcode className="size-4" aria-hidden /> Abrir balcão</Button>}>
    <section className={adminPanel + " border-indigo-200 bg-indigo-50/60"}>
      <AdminSectionTitle tone="indigo" icon={CalendarDays}>Filtros</AdminSectionTitle>
      <form action={healthPath} className="grid items-end gap-3 sm:grid-cols-2 xl:grid-cols-6">
        <FormInput label="Mês das vendas" name="mes" type="month" min="2020-01" max={filters.current} defaultValue={filters.month} />
        <FormSelect label="Canal da venda" name="canal" defaultValue={filters.channel} options={[
          { value: "todos", label: "Balcão e online" }, { value: "balcao", label: "Balcão" }, { value: "online", label: "Online" },
        ]} />
        <FormSelect label="Categoria dos produtos" name="categoria" defaultValue={filters.category} options={[
          { value: "", label: "Todas as categorias" }, ...categories.map(item => ({ value: item.name, label: item.name })),
        ]} />
        <FormInput label="Estoque baixo até" name="saldo" type="number" min={0} max={999} defaultValue={filters.limit} />
        <FormSelect label="Sem movimento há" name="dias" defaultValue={String(filters.days)} options={
          [30, 60, 90, 180].map(n => ({ value: String(n), label: n + " dias" }))
        } />
        <Button type="submit" className="h-11">Aplicar filtros</Button>
      </form>
    </section>
    <dl className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
      <AdminMeasure label="Total vendido" value={money(data.total)} icon={Wallet} tone="emerald" emphasis />
      <AdminMeasure label="Vendas registradas" value={data.salesCount} icon={ShoppingBag} tone="indigo" />
      <AdminMeasure label="Produtos sem venda" value={unsold.length} icon={Package} tone="amber" />
      <AdminMeasure label="Produtos com estoque baixo" value={data.low.length} icon={AlertTriangle} tone="rose" />
    </dl>
    <p className="text-sm text-stone-700">Vendas de balcão registradas, sem devoluções, e pedidos online pagos. A categoria filtra os rankings e os alertas de estoque.</p>
    <StoreSalesChart key={base.toString()} timeline={data.timeline} month={filters.month} />
    <StoreProductRankings items={data.products.filter(item => item.quantity > 0)} />
    <details className={adminPanel}>
      <summary className="cursor-pointer font-semibold">Produtos sem venda no período ({unsold.length})</summary>
      {unsold.length ? <ul className="grid gap-1 text-sm sm:grid-cols-2">{unsold.slice(0, 12).map(item => <li key={item.id} className="rounded bg-stone-50 p-2">{item.name} · {item.code}</li>)}</ul>
        : <p className="text-sm text-stone-700">Todos os produtos deste recorte tiveram vendas.</p>}
      {unsold.length > 12 && <a href={exportUrl("produtos")} download className={adminAction}>Baixar lista completa de produtos</a>}
    </details>
    <div className="grid gap-3 xl:grid-cols-2">
      <section className={adminPanel}>
        <AdminSectionTitle tone="rose" icon={AlertTriangle}>Estoque baixo</AdminSectionTitle>
        <p className="text-sm text-stone-700">{data.low.length} produtos com até {filters.limit} unidades no estoque físico.</p>
        {data.low.slice(0, 8).map(item => <div key={item.id} className="flex items-baseline justify-between gap-3 rounded-lg border border-rose-100 bg-rose-50 p-2 text-sm">
          <Link className={adminNameLink} href={"/admin/operacao/estoque?" + new URLSearchParams({ busca: item.code })}>{item.name}</Link>
          <strong className="whitespace-nowrap text-rose-950">{item.stock} un.</strong>
        </div>)}
      </section>
      <section className={adminPanel}>
        <AdminSectionTitle tone="amber" icon={CalendarDays}>Estoque sem movimentação</AdminSectionTitle>
        <p className="text-sm text-stone-700">{data.idle.length} produtos com saldo e sem movimentação há pelo menos {filters.days} dias.</p>
        {data.idle.slice(0, 8).map(item => <div key={item.id} className="grid gap-0.5 rounded-lg border border-amber-100 bg-amber-50 p-2 text-sm">
          <Link className={adminNameLink} href={"/admin/operacao/estoque?" + new URLSearchParams({ busca: item.code })}>{item.name}</Link>
          <span className="text-stone-800">{item.stock} un. · {item.last && storeDateTime.format(item.last)}</span>
        </div>)}
        {data.untracked.length > 0 && <p className="text-xs text-stone-700">{data.untracked.length} produtos com saldo ainda não têm histórico de movimentação.</p>}
      </section>
    </div>
    <section className={adminPanel}>
      <AdminSectionTitle tone="sky" icon={ChartNoAxesCombined}>Relatórios em planilha</AdminSectionTitle>
      <div className="flex flex-wrap gap-2">
        {[["vendas", "Vendas por dia"], ["produtos", "Vendas por produto"], ["estoque", "Alertas de estoque"]].map(([type, label]) =>
          <a key={type} className={adminAction} href={exportUrl(type)} download><ArrowDownToLine className="size-4" aria-hidden />{label}</a>)}
      </div>
    </section>
  </AdminPage>;
}
