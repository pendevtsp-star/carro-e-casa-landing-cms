import { Banknote, CalendarDays, Download, MousePointerClick, Receipt, ShoppingBag, Users, View } from "lucide-react";
import Link from "next/link";

import { AdminPage } from "@/components/admin/admin-page";
import { adminAction, adminPanel } from "@/components/admin/admin-controls";
import { CampaignLinkBuilder } from "@/components/admin/campaign-link-builder";
import { SitePerformanceChart } from "@/components/admin/site-performance-chart";
import { FormInput, FormSelect } from "@/components/admin/form-input";
import { Button } from "@/components/ui/button";
import { requireCapability } from "@/lib/admin-auth";
import { can } from "@/lib/admin-permissions";
import { money } from "@/lib/catalog";
import { getSiteSetting } from "@/lib/content";
import { getMetricsRange, metricDateKey, metricsChartInterval, metricsMonthHistory } from "@/lib/metrics-period";
import { formatMetricPageLabel } from "@/lib/metrics-summary";
import { prisma } from "@/lib/prisma";
import { loadSitePerformance } from "@/lib/site-performance";
import { buildWhatsappUrl, cn } from "@/lib/utils";

type MetricsParams = {
  period?: string;
  mes?: string;
  start?: string;
  end?: string;
  category?: string;
  event?: string;
  device?: string;
  source?: string;
};

const eventLabels: Record<string, string> = {
  page_view: "Visualização de página",
  section_view: "Visualização de seção",
  click_whatsapp: "Clique no WhatsApp",
  click_instagram: "Clique no Instagram",
  click_email: "Clique em e-mail",
  click_maps: "Clique no Maps",
  click_business_page: "Clique em empresas",
  click_anchor: "Clique no menu ou seção",
  click_store: "Clique para abrir a loja",
  click_product: "Clique para ver um produto",
  click_cart: "Clique para abrir o carrinho",
  click_add_to_cart: "Clique em Adicionar ao carrinho",
  click_review_order: "Clique em Revisar pedido",
};

const categoryLabels: Record<string, string> = {
  traffic: "Tráfego", conversion: "Conversão", social: "Social", contact: "Contato",
  navigation: "Navegação", engagement: "Engajamento",
};

const deviceLabels: Record<string, string> = {
  desktop: "Computador", mobile: "Celular", tablet: "Tablet", unknown: "Indefinido",
};

const periods = [
  { value: "today", label: "Hoje" },
  { value: "7", label: "7 dias" },
  { value: "30", label: "30 dias" },
  { value: "month", label: "Este mês" },
  { value: "90", label: "90 dias" },
];

const number = new Intl.NumberFormat("pt-BR");
const dateLabel = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Maceio", dateStyle: "short" });
const timeLabel = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Maceio", dateStyle: "short", timeStyle: "short" });
const eventNameLabel = (name: string) => eventLabels[name] ?? name;
const sourceLabel = (source: string | null) => source || "Direto / sem UTM";

function ranked(items: { label: string; count: number }[]) {
  const totals = new Map<string, number>();
  for (const { label, count } of items) totals.set(label, (totals.get(label) ?? 0) + count);
  return [...totals].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count);
}

export default async function MetricsPage({ searchParams }: { searchParams: Promise<MetricsParams> }) {
  const user = await requireCapability("viewMetrics");
  const includeSales = can(user.role, "manageOrders");
  const params = Object.fromEntries(Object.entries(await searchParams).filter(([, value]) => typeof value === "string" && value)) as MetricsParams;
  const now = new Date();
  const range = getMetricsRange(params, now);
  const { start, end } = range;
  const last = new Date(end.getTime() - 1);
  const interval = metricsChartInterval(start, end);
  const renderedDateRange = dateLabel.format(start) + " a " + dateLabel.format(last);
  const where = {
    createdAt: { gte: start, lt: end },
    ...(params.category ? { eventCategory: params.category } : {}),
    ...(params.event ? { eventName: params.event } : {}),
    ...(params.device ? { deviceType: params.device } : {}),
    ...(params.source ? { utmSource: params.source === "__direct" ? null : params.source } : {}),
  };
  const viewWhere = { AND: [where, { eventName: "page_view" }] };
  const clickWhere = { AND: [where, { eventName: { startsWith: "click\\_" } }] };

  const [
    settings, performance, history, eventCounts, sourceCounts, deviceCounts, pageCounts, clickCounts,
    recentEvents, allEventNames, allCategories, allDevices, allSources,
  ] = await Promise.all([
    getSiteSetting(),
    loadSitePerformance(range, interval, includeSales),
    loadSitePerformance(metricsMonthHistory(now), "month", includeSales),
    prisma.analyticsEvent.groupBy({ by: ["eventName"], where, _count: { _all: true } }),
    prisma.analyticsEvent.groupBy({ by: ["utmSource"], where: viewWhere, _count: { _all: true } }),
    prisma.analyticsEvent.groupBy({ by: ["deviceType"], where, _count: { _all: true } }),
    prisma.analyticsEvent.groupBy({ by: ["pagePath"], where: viewWhere, _count: { _all: true } }),
    prisma.analyticsEvent.groupBy({ by: ["eventName", "eventLabel"], where: clickWhere, _count: { _all: true } }),
    prisma.analyticsEvent.findMany({
      where, orderBy: { createdAt: "desc" }, take: 30,
      select: { id: true, eventName: true, eventLabel: true, pagePath: true, targetUrl: true, utmSource: true, deviceType: true, browser: true, createdAt: true },
    }),
    prisma.analyticsEvent.groupBy({ by: ["eventName"], orderBy: { eventName: "asc" } }),
    prisma.analyticsEvent.groupBy({ by: ["eventCategory"], orderBy: { eventCategory: "asc" } }),
    prisma.analyticsEvent.groupBy({ by: ["deviceType"], orderBy: { deviceType: "asc" } }),
    prisma.analyticsEvent.groupBy({ by: ["utmSource"], orderBy: { utmSource: "asc" } }),
  ]);

  const totalEvents = eventCounts.reduce((sum, row) => sum + row._count._all, 0);
  const detailViews = eventCounts.find(row => row.eventName === "page_view")?._count._all ?? 0;
  const detailClicks = clickCounts.reduce((sum, row) => sum + row._count._all, 0);
  const filters = Object.entries(params).filter(([name]) => ["event", "device", "source", "category"].includes(name));
  const dateParams = Object.entries(params).filter(([name]) => ["period", "mes", "start", "end"].includes(name));
  const exportQuery = new URLSearchParams(Object.entries(params)).toString();
  const clearQuery = new URLSearchParams(dateParams).toString();
  const periodUrl = (period: string) => "/admin/metricas?" + new URLSearchParams([...filters, ["period", period]]);
  const { total } = performance;
  const cards = [
    { title: "Visitas", value: number.format(total.visits), detail: "Sessões com pelo menos uma página vista", icon: Users, color: "bg-brand/20 text-stone-950" },
    { title: "Páginas vistas", value: number.format(total.views), detail: "Visualizações de todas as páginas do site", icon: View, color: "bg-amber-100 text-amber-950" },
    { title: "Cliques registrados", value: number.format(total.clicks), detail: number.format(total.whatsapp) + " no WhatsApp", icon: MousePointerClick, color: "bg-sky-100 text-sky-950" },
    ...(total.sales ? [
      { title: "Vendas pagas", value: number.format(total.sales.paid), detail: number.format(total.sales.orders) + " pedidos gerados no período", icon: ShoppingBag, color: "bg-emerald-100 text-emerald-950" },
      { title: "Valor recebido", value: money(total.sales.revenue), detail: "Total dos pedidos marcados como pagos", icon: Banknote, color: "bg-emerald-100 text-emerald-950" },
    ] : []),
  ];

  return (
    <AdminPage
      title="Métricas do site"
      description="Acompanhe o desempenho do site institucional e da loja online no mesmo painel."
      actions={
        <a href={"/admin/metricas/export" + (exportQuery ? "?" + exportQuery : "")}
          className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-brand-dark px-4 text-sm font-semibold text-white hover:bg-stone-800 focus-visible:outline-2 focus-visible:outline-offset-2">
          <Download className="size-4" aria-hidden /> Exportar eventos CSV
        </a>
      }
    >
      <section className={adminPanel} aria-label="Período do relatório">
        <nav aria-label="Períodos rápidos" className="flex flex-wrap items-center gap-2">
          {periods.map(({ value, label }) => (
            <Link key={value} href={periodUrl(value)} aria-current={range.period === value && !range.month ? "true" : undefined}
              className={cn(adminAction, range.period === value && !range.month && "border-brand bg-brand hover:bg-amber-400")}>
              {label}
            </Link>
          ))}
        </nav>
        <form action="/admin/metricas" className="grid items-end gap-3 border-t border-line pt-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
          {filters.map(([name, value]) => <input key={name} name={name} type="hidden" value={value} />)}
          <FormInput label="De" name="start" type="date" defaultValue={metricDateKey(start)} required />
          <FormInput label="Até" name="end" type="date" defaultValue={metricDateKey(last)} required />
          <Button type="submit" variant="secondary"><CalendarDays className="size-4" aria-hidden /> Aplicar período</Button>
        </form>
      </section>

      <section aria-labelledby="resumo-periodo" className="grid gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="resumo-periodo" className="text-lg font-bold">Resumo do período</h2>
          <p className="text-sm font-medium text-stone-700 tabular-nums">{renderedDateRange}</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[repeat(auto-fit,minmax(9.5rem,1fr))]">
          {cards.map(({ title, value, detail, icon: Icon, color }) => (
            <div key={title} className="grid min-w-0 content-start gap-2 rounded-xl border border-line bg-white p-4 shadow-sm">
              <div className="flex min-w-0 items-center gap-2">
                <span className={cn("grid size-8 shrink-0 place-items-center rounded-lg", color)}><Icon className="size-4" aria-hidden /></span>
                <h3 className="text-sm font-semibold text-stone-800">{title}</h3>
              </div>
              <p className="break-words text-2xl font-bold tabular-nums">{value}</p>
              <p className="text-xs leading-5 text-stone-600">{detail}</p>
            </div>
          ))}
        </div>
        {includeSales && <p className="flex items-start gap-2 text-pretty text-sm text-stone-700">
          <Receipt className="mt-0.5 size-4 shrink-0" aria-hidden /> As vendas entram na data em que a equipe registra o pagamento. O total inclui os pedidos do catálogo online.
        </p>}
      </section>

      <SitePerformanceChart
        id="historico-mensal" title="Histórico mensal" description="Compare os últimos 12 meses. Selecione uma barra para ver os números do mês."
        rows={history.rows} interval="month" browseMonths
      />
      <SitePerformanceChart
        id="evolucao-periodo" title={interval === "day" ? "Evolução diária" : "Evolução por mês"}
        description={"Resultado de " + renderedDateRange + "."} rows={performance.rows} interval={interval}
      />

      <section id="analise-detalhada" className="grid scroll-mt-24 gap-4" aria-labelledby="analise-detalhada-titulo">
        <div>
          <h2 id="analise-detalhada-titulo" className="text-xl font-bold">Origem dos acessos e detalhes</h2>
          <p className="mt-1 text-pretty text-sm text-stone-700">Os filtros abaixo valem para os eventos desta seção.</p>
        </div>
        <form action="/admin/metricas#analise-detalhada" className={adminPanel}>
          {dateParams.map(([name, value]) => <input key={name} name={name} type="hidden" value={value} />)}
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <FormSelect label="Evento" name="event" defaultValue={params.event} options={[
              { value: "", label: "Todos" }, ...allEventNames.map(({ eventName }) => ({ value: eventName, label: eventNameLabel(eventName) })),
            ]} />
            <FormSelect label="Dispositivo" name="device" defaultValue={params.device} options={[
              { value: "", label: "Todos" }, ...allDevices.map(({ deviceType }) => ({ value: deviceType, label: deviceLabels[deviceType] ?? deviceType })),
            ]} />
            <FormSelect label="Origem" name="source" defaultValue={params.source} options={[
              { value: "", label: "Todas" }, { value: "__direct", label: "Direto / sem UTM" },
              ...allSources.flatMap(({ utmSource }) => utmSource ? [{ value: utmSource, label: utmSource }] : []),
            ]} />
            <FormSelect label="Categoria" name="category" defaultValue={params.category} options={[
              { value: "", label: "Todas" }, ...allCategories.map(({ eventCategory }) => ({ value: eventCategory, label: categoryLabels[eventCategory] ?? eventCategory })),
            ]} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" variant="secondary">Aplicar filtros</Button>
            {!!filters.length && <Link href={"/admin/metricas" + (clearQuery ? "?" + clearQuery : "") + "#analise-detalhada"} className={adminAction}>Limpar filtros</Link>}
          </div>
        </form>

        <div className="grid gap-4 xl:grid-cols-2">
          <MetricList title="Origem dos acessos" items={ranked(sourceCounts.map(row => ({ label: sourceLabel(row.utmSource), count: row._count._all })))} total={detailViews} />
          <MetricList title="Páginas mais acessadas" items={ranked(pageCounts.map(row => ({ label: formatMetricPageLabel(row.pagePath), count: row._count._all })))} total={detailViews} />
          <MetricList title="Botões e links mais clicados" items={ranked(clickCounts.map(row => ({ label: row.eventLabel || eventNameLabel(row.eventName), count: row._count._all })))} total={detailClicks} />
          <MetricList title="Dispositivos" items={ranked(deviceCounts.map(row => ({ label: deviceLabels[row.deviceType] ?? row.deviceType, count: row._count._all })))} total={totalEvents} />
          <MetricList title="Eventos mais registrados" items={ranked(eventCounts.map(row => ({ label: eventNameLabel(row.eventName), count: row._count._all })))} total={totalEvents} />
        </div>

        <CampaignLinkBuilder siteUrl={process.env.NEXT_PUBLIC_SITE_URL || "https://lojacarroecasa.com.br"}
          whatsappUrl={buildWhatsappUrl(settings.whatsappNumber, settings.whatsappMessage)} instagramUrl={settings.instagramUrl} />

        <section className={adminPanel} aria-labelledby="eventos-recentes">
          <h3 id="eventos-recentes" className="text-lg font-bold">Eventos recentes</h3>
          {!recentEvents.length ? <p className="text-sm text-stone-700">Nenhum evento para os filtros selecionados.</p> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[48rem] text-left text-sm">
                <thead className="bg-background text-stone-700">
                  <tr>{["Data", "Evento", "Detalhe", "Página", "Origem", "Dispositivo"].map(label => <th scope="col" key={label} className="p-2">{label}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {recentEvents.map(event => (
                    <tr key={event.id}>
                      <td className="p-2 text-stone-700 tabular-nums">{timeLabel.format(event.createdAt)}</td>
                      <td className="p-2 font-semibold">{eventNameLabel(event.eventName)}</td>
                      <td className="max-w-44 break-words p-2 text-stone-700">{event.eventLabel || event.targetUrl || "—"}</td>
                      <td className="max-w-44 break-words p-2 text-stone-700">{formatMetricPageLabel(event.pagePath)}</td>
                      <td className="max-w-36 break-words p-2 text-stone-700">{sourceLabel(event.utmSource)}</td>
                      <td className="p-2 text-stone-700">{deviceLabels[event.deviceType] ?? event.deviceType}{event.browser && " / " + event.browser}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </section>
    </AdminPage>
  );
}

function MetricList({ title, items, total }: { title: string; items: { label: string; count: number }[]; total: number }) {
  return (
    <section className={adminPanel}>
      <h3 className="text-lg font-bold">{title}</h3>
      {items.length ? (
        <ol className="grid gap-3">
          {items.slice(0, 8).map(({ label, count }) => {
            const share = total ? count / total * 100 : 0;
            return <li key={label} className="grid gap-1.5">
              <div className="flex justify-between gap-3 text-sm">
                <span className="min-w-0 break-words font-medium">{label}</span>
                <span className="shrink-0 text-stone-700 tabular-nums">{number.format(count)} · {share.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%</span>
              </div>
              <div aria-hidden className="h-2 rounded-full bg-stone-100">
                <div className="h-2 rounded-full bg-brand" style={{ width: share + "%" }} />
              </div>
            </li>;
          })}
        </ol>
      ) : <p className="text-sm text-stone-700">Sem dados no período.</p>}
    </section>
  );
}
