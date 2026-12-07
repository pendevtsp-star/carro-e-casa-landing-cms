import Link from "next/link";
import { ArrowDownLeft, ArrowDownToLine, ArrowUpRight, CalendarDays, ChartNoAxesCombined, CircleDollarSign, Receipt, Wallet } from "lucide-react";
import { AdminPage } from "@/components/admin/admin-page";
import { adminAction, adminNameLink, adminPanel } from "@/components/admin/admin-controls";
import { AdminBadge, AdminMeasure, AdminSectionTitle } from "@/components/admin/admin-visual";
import { FormInput, FormSelect } from "@/components/admin/form-input";
import { StoreSalesChart } from "@/components/admin/store-health-charts";
import { Button } from "@/components/ui/button";
import { requireCapability } from "@/lib/admin-auth";
import { installmentLabel, money } from "@/lib/catalog";
import { accountsPath, displayDay, reportsPath, settlementMethods } from "@/lib/store-finance";
import { storeDateTime } from "@/lib/store-labels";
import { itemSalesPath } from "@/lib/store-item-sales";
import { financeReport, reportFilters, reportViews, salesReport, type ReportFilters } from "@/lib/store-reports";
import { reportPayments } from "@/lib/store-sales";

function reportUrl(filters: ReportFilters, extra?: Record<string, string>) {
  return "?" + new URLSearchParams({ visao: filters.view, mes: filters.month,
    ...(filters.payment ? { pagamento: filters.payment } : {}),
    ...(filters.direction ? { tipo: filters.direction === "PAYABLE" ? "pagar" : "receber" } : {}), ...extra });
}

function Pages({ filters, page, pages, count }: { filters: ReportFilters; page: number; pages: number; count: number }) {
  const href = (at: number) => reportsPath + reportUrl(filters, { pagina: String(at) }) + "#registros";
  return <nav className="flex flex-wrap items-center justify-between gap-2 text-sm" aria-label="Páginas do relatório">
    <span>{count} registros · Página {page} de {pages}</span><div className="flex gap-2">
      {page > 1 && <Button href={href(page - 1)} variant="secondary">Anterior</Button>}
      {page < pages && <Button href={href(page + 1)} variant="secondary">Próxima</Button>}
    </div>
  </nav>;
}

function TableHeader({ columns }: { columns: string[] }) {
  return <thead className="bg-indigo-50 text-indigo-950"><tr>
    {columns.map(label => <th key={label} scope="col" className="p-2.5">{label}</th>)}
  </tr></thead>;
}

async function SalesView({ filters }: { filters: ReportFilters }) {
  const data = await salesReport(filters);
  const totalOnline = data.timeline.reduce((sum, point) => sum + point.online, 0);
  const totalCounter = data.timeline.reduce((sum, point) => sum + point.counter, 0);
  return <>
    <dl className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
      <AdminMeasure icon={Wallet} tone="emerald" label="Total vendido" value={money(data.total)} emphasis />
      <AdminMeasure icon={Receipt} tone="indigo" label="Vendas registradas" value={data.count} />
      <AdminMeasure icon={CircleDollarSign} tone="sky" label="Valor médio por venda" value={money(data.count ? Math.round(data.total / data.count) : 0)} />
      <AdminMeasure icon={Receipt} tone="amber" label="Descontos concedidos" value={money(data.discounts)} />
    </dl>
    <p className="text-sm text-stone-700">O balcão entra pela data da venda, excluídas as devoluções. A loja online entra pela data do pagamento registrado.</p>
    <StoreSalesChart key={reportUrl(filters)} timeline={data.timeline} month={filters.month} />
    {filters.view === "unificado" && <dl className="grid gap-2 md:grid-cols-2">
      <AdminMeasure tone="indigo" icon={Wallet} label="Total do balcão" value={money(totalCounter)} />
      <AdminMeasure tone="emerald" icon={Wallet} label="Total da loja online" value={money(totalOnline)} />
    </dl>}
    <section className={adminPanel}>
      <AdminSectionTitle tone="sky" icon={Wallet}>Formas de pagamento</AdminSectionTitle>
      {!data.byMethod.length && <p className="text-sm text-stone-700">Sem vendas neste recorte.</p>}
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{data.byMethod.map(method => <div key={method.payment}
        className="flex justify-between gap-2 rounded-lg bg-sky-50 p-3 text-sm">
        <span>{reportPayments[method.payment]} · {method.count}</span><strong>{money(method.amount)}</strong>
      </div>)}</div>
    </section>
    <section id="registros" className={adminPanel + " scroll-mt-24"}>
      <AdminSectionTitle tone="indigo" icon={Receipt}>Vendas do período</AdminSectionTitle>
      {!data.rows.length && <p className="text-sm text-stone-700">Nenhuma venda encontrada para os filtros selecionados.</p>}
      {!!data.rows.length && <div className="overflow-x-auto"><table className="w-full min-w-[42rem] text-left text-sm">
        <TableHeader columns={["Venda", "Canal", "Data", "Pagamento", "Descontos", "Total"]} />
        <tbody>{data.rows.map(sale => <tr key={sale.channel + sale.id} className="border-b border-indigo-100">
          <th scope="row" className="p-2.5"><Link className={adminNameLink} href={sale.channel === "balcao"
            ? "/admin/imprimir/venda/" + sale.id : "/admin/pedidos?" + new URLSearchParams({ busca: sale.code })}>{sale.code}</Link></th>
          <td className="p-2.5">{sale.channel === "online" ? "Online" : "Balcão"}</td>
          <td className="p-2.5">{storeDateTime.format(sale.at)}</td>
          <td className="p-2.5">{reportPayments[sale.payment]}{sale.installments && <p className="text-xs text-stone-700">{installmentLabel(sale.total, sale.installments)}</p>}</td>
          <td className="p-2.5">{money(sale.discount)}</td><td className="p-2.5 font-semibold">{money(sale.total)}</td>
        </tr>)}</tbody>
      </table></div>}
      <Pages filters={filters} page={data.page} pages={data.pages} count={data.count} />
    </section>
  </>;
}

async function FinanceView({ filters }: { filters: ReportFilters }) {
  const data = await financeReport(filters);
  const outstanding = (direction: string) => {
    const row = data.due.find(item => item.direction === direction);
    return (row?._sum.amount ?? 0) - (row?._sum.settled ?? 0);
  };
  return <>
    <dl className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
      <AdminMeasure icon={ArrowDownLeft} tone="emerald" label="Recebimentos baixados" value={money(data.incoming)} />
      <AdminMeasure icon={ArrowUpRight} tone="rose" label="Pagamentos baixados" value={money(data.outgoing)} />
      <AdminMeasure icon={Wallet} tone="indigo" label="Diferença das baixas" value={money(data.incoming - data.outgoing)} emphasis />
    </dl>
    <p className="text-sm text-stone-700">Este relatório usa as baixas de contas. As vendas do balcão e os pedidos online pagos aparecem nas guias de vendas.</p>
    <StoreSalesChart key={reportUrl(filters)} timeline={data.timeline} month={filters.month} financial />
    <section className={adminPanel}>
      <AdminSectionTitle tone="amber" icon={CalendarDays}>Contas com vencimento no mês</AdminSectionTitle>
      <p className="text-sm text-stone-700">Saldo em aberto hoje dos lançamentos que vencem no período selecionado.</p>
      <dl className="grid gap-2 sm:grid-cols-2">
        <AdminMeasure icon={ArrowUpRight} tone="rose" label="A pagar" value={money(outstanding("PAYABLE"))} />
        <AdminMeasure icon={ArrowDownLeft} tone="emerald" label="A receber" value={money(outstanding("RECEIVABLE"))} />
      </dl>
    </section>
    <section id="registros" className={adminPanel + " scroll-mt-24"}>
      <AdminSectionTitle tone="indigo" icon={Receipt}>Movimentações registradas</AdminSectionTitle>
      {!data.rows.length && <p className="text-sm text-stone-700">Nenhuma baixa no período selecionado.</p>}
      {!!data.rows.length && <div className="overflow-x-auto"><table className="w-full min-w-[42rem] text-left text-sm">
        <TableHeader columns={["Conta", "Data da baixa", "Forma", "Valor", "Situação"]} />
        <tbody>{data.rows.map(row => <tr key={row.id} className="border-b border-indigo-100">
          <th scope="row" className="p-2.5"><Link className={adminNameLink} href={accountsPath + "/" + row.accountId}>{row.account.description}</Link>
            <p className="text-xs font-normal text-stone-700">{row.account.counterparty}</p></th>
          <td className="p-2.5">{displayDay(row.settledOn)}</td>
          <td className="p-2.5">{settlementMethods[row.method as keyof typeof settlementMethods] ?? row.method}</td>
          <td className="p-2.5 font-semibold">{row.account.direction === "PAYABLE" ? "− " : "+ "}{money(row.amount)}</td>
          <td className="p-2.5"><AdminBadge tone={row.reversedAt ? "rose" : "emerald"}>{row.reversedAt ? "Estornada" : "Registrada"}</AdminBadge></td>
        </tr>)}</tbody>
      </table></div>}
      <Pages filters={filters} page={data.page} pages={data.pages} count={data.count} />
    </section>
  </>;
}

export default async function ReportsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireCapability("manageStore");
  const filters = reportFilters(await searchParams);
  const financial = filters.view === "financeiro";
  const exportUrl = reportsPath + "/exportar" + reportUrl(filters);
  return <AdminPage title="Relatórios" appearance={{ tone: "indigo", icon: ChartNoAxesCombined }}
    description="Compare os canais de venda e acompanhe os pagamentos e recebimentos lançados no financeiro.">
    <nav className="flex flex-wrap gap-2" aria-label="Visões de relatório">
      {Object.entries(reportViews).map(([value, label]) => <Button key={value}
        href={reportsPath + "?" + new URLSearchParams({ visao: value, mes: filters.month })}
        variant={filters.view === value ? "dark" : "secondary"}>{label}</Button>)}
      <Button href={itemSalesPath} variant="secondary">Vendas por item</Button>
    </nav>
    <section className={adminPanel + " border-indigo-200 bg-indigo-50/60"}>
      <AdminSectionTitle tone="indigo" icon={CalendarDays}>{reportViews[filters.view]}</AdminSectionTitle>
      <form action={reportsPath} className="flex flex-wrap items-end gap-2">
        <input type="hidden" name="visao" value={filters.view} />
        <FormInput label="Mês do relatório" type="month" name="mes" min="2020-01" max={filters.current} defaultValue={filters.month} />
        {financial ? <FormSelect label="Tipo da conta" name="tipo" defaultValue={filters.direction === "PAYABLE" ? "pagar" : filters.direction ? "receber" : ""} options={[
          { value: "", label: "A pagar e a receber" }, { value: "pagar", label: "Contas a pagar" }, { value: "receber", label: "Contas a receber" },
        ]} /> : <FormSelect label="Forma de pagamento" name="pagamento" defaultValue={filters.payment ?? ""} options={[
          { value: "", label: "Todas" }, ...Object.entries(reportPayments).map(([value, label]) => ({ value, label })),
        ]} />}
        <Button type="submit" variant="secondary" className="h-11">Aplicar filtros</Button>
      </form>
      <div className="flex flex-wrap gap-2">
        <a href={exportUrl} className={adminAction} download><ArrowDownToLine className="size-4" aria-hidden /> {financial ? "Baixar baixas em CSV" : "Baixar vendas em CSV"}</a>
        {financial && <a href={exportUrl + "&dados=contas"} className={adminAction} download><ArrowDownToLine className="size-4" aria-hidden /> Baixar contas em CSV</a>}
      </div>
    </section>
    {financial ? <FinanceView filters={filters} /> : <SalesView filters={filters} />}
  </AdminPage>;
}
