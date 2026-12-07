import Link from "next/link";
import {
  Activity, ArrowUpRight, Box, ChartNoAxesCombined, CircleDollarSign, Clock3, GalleryHorizontal,
  Globe2, ListChecks, PackagePlus, Plus, ScanBarcode, ShoppingBag, Star, Tags, TicketPercent, Wallet,
  type LucideIcon,
} from "lucide-react";
import { AdminPage } from "@/components/admin/admin-page";
import { adminAction } from "@/components/admin/admin-controls";
import { DashboardChart } from "@/components/admin/dashboard-chart";
import { AdminBadge, AdminSectionTitle } from "@/components/admin/admin-visual";
import { StoreProductRankings } from "@/components/admin/store-health-charts";
import { InstitutionalEmailCard } from "@/components/admin/institutional-email-card";
import { Button } from "@/components/ui/button";
import { getCurrentAdminUser } from "@/lib/admin-auth";
import { can, canAccessAdminPath } from "@/lib/admin-permissions";
import { orderOverview, overviewPeriod, siteOverview } from "@/lib/admin-overview";
import { money, orderProgressLabels } from "@/lib/catalog";
import { catalogSettings } from "@/lib/catalog-data";
import { getBrands, getCarouselSlides, getCategories, getFaqItems, getGoogleReviews } from "@/lib/content";
import { prisma } from "@/lib/prisma";
import { healthFilters, healthPath, storeHealth } from "@/lib/store-health";

const number = new Intl.NumberFormat("pt-BR");
const links = [
  ["Abrir balcão", "/admin/operacao/balcao", ScanBarcode],
  ["Saúde da loja", "/admin/operacao/saude", ChartNoAxesCombined],
  ["Contas a pagar e receber", "/admin/operacao/contas", Wallet],
  ["Relatórios", "/admin/operacao/relatorios", ChartNoAxesCombined],
  ["Caixa", "/admin/operacao/caixa", Wallet],
  ["Estoque físico", "/admin/operacao/estoque", Box],
  ["Produtos e estoque", "/admin/catalogo", Box],
  ["Cupons", "/admin/catalogo/cupons", TicketPercent],
  ["Página inicial do site", "/admin/home", Globe2],
  ["Banners", "/admin/carrossel", GalleryHorizontal],
  ["Métricas do site", "/admin/metricas", ChartNoAxesCombined],
] as const;

function SummaryCard({ label, value, detail, href, icon: Icon, tone }: {
  label: string; value: string; detail: string; href: string; icon: LucideIcon; tone: string;
}) {
  return (
    <Link href={href} className="group min-w-0 rounded-xl border border-stone-200 bg-white p-4 shadow-sm hover:border-stone-400 focus-visible:outline-2 focus-visible:outline-offset-2 sm:p-5">
      <div className="flex items-start justify-between gap-2">
        <span className={"grid size-10 shrink-0 place-items-center rounded-lg " + tone}><Icon className="size-5" aria-hidden /></span>
        <ArrowUpRight className="size-4 text-stone-500 group-hover:text-brand-dark" aria-hidden />
      </div>
      <p className="mt-4 text-sm font-semibold text-stone-700">{label}</p>
      <p className="mt-1 break-words text-2xl font-bold tabular-nums sm:text-3xl">{value}</p>
      <p className="mt-1 text-xs text-stone-600">{detail}</p>
    </Link>
  );
}

const queueStages = [
  { state: "PENDING", label: "Aguardando confirmação", color: "bg-amber-500" },
  { state: "TO_PREPARE", label: orderProgressLabels.TO_PREPARE, color: "bg-sky-600" },
  { state: "READY_FOR_PICKUP", label: orderProgressLabels.READY_FOR_PICKUP, color: "bg-emerald-600" },
  { state: "OUT_FOR_DELIVERY", label: orderProgressLabels.OUT_FOR_DELIVERY, color: "bg-teal-600" },
] as const;

function OrderQueue({ queue }: { queue: Awaited<ReturnType<typeof orderOverview>>["queue"] }) {
  const stages = queueStages.map(stage => ({
    ...stage, count: queue.filter(group => stage.state === "PENDING" ? group.status === "PENDING"
      : group.status === "CONFIRMED" && group.progress === stage.state).reduce((sum, group) => sum + group._count._all, 0),
  }));
  const total = stages.reduce((sum, stage) => sum + stage.count, 0);
  return (
    <section className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm sm:p-5" aria-labelledby="order-queue">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id="order-queue" className="flex items-center gap-2 text-base font-bold"><ListChecks className="size-4" aria-hidden />Fila de pedidos</h2>
          <p className="mt-1 text-sm text-stone-600">{number.format(total)} {total === 1 ? "pedido em andamento" : "pedidos em andamento"}</p>
        </div>
        <Link href="/admin/pedidos" className={adminAction}>Ver pedidos</Link>
      </div>
      <ul className="mt-5 grid gap-4">
        {stages.map(stage => (
          <li key={stage.state}>
            <Link href={"/admin/pedidos?estado=" + stage.state} className="block rounded-md focus-visible:outline-2 focus-visible:outline-offset-2">
              <span className="mb-1.5 flex items-center justify-between gap-2 text-sm">
                <span className="font-semibold text-stone-800">{stage.label}</span>
                <strong className="tabular-nums">{number.format(stage.count)}</strong>
              </span>
              <span className="block h-2 overflow-hidden rounded-full bg-stone-100" aria-hidden>
                <span className={"block h-full rounded-full " + stage.color} style={{ width: (total ? stage.count / total * 100 : 0) + "%" }} />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default async function AdminDashboardPage() {
  const user = await getCurrentAdminUser();
  const ordersAllowed = can(user, "manageOrders");
  const catalogAllowed = can(user, "manageCatalog");
  const managesSite = can(user, "manageSite");
  const managesContent = can(user, "manageContent");
  const managesMedia = can(user, "manageMedia");
  const period = overviewPeriod();
  const shop = healthFilters({});
  const [orders, products, store, views, slides, content, business] = await Promise.all([
    ordersAllowed ? orderOverview(period) : null,
    catalogAllowed ? prisma.catalogProduct.count({ where: { active: true, archivedAt: null } }) : null,
    catalogAllowed ? catalogSettings() : null,
    can(user, "viewMetrics") ? siteOverview(period) : null,
    managesMedia ? getCarouselSlides(false) : null,
    managesContent ? Promise.all([getBrands(false), getCategories(false), getFaqItems(false), getGoogleReviews(false)]) : null,
    can(user, "manageStore") ? storeHealth(shop) : null,
  ]);
  const visibleLinks = links.filter(([, href]) => canAccessAdminPath(user, href));
  const pending = orders?.queue.filter(group => group.status === "PENDING").reduce((sum, group) => sum + group._count._all, 0) ?? 0;
  const orderCount = orders?.daily.reduce((sum, day) => sum + day.count, 0) ?? 0;
  const contentCounts = [
    ...(slides ? [{ label: "Banners", count: slides.length, href: "/admin/carrossel", icon: GalleryHorizontal }] : []),
    ...(content ? [
      { label: "Marcas", count: content[0].length, href: "/admin/marcas", icon: Tags },
      { label: "Categorias", count: content[1].length, href: "/admin/categorias", icon: Box },
      { label: "Perguntas frequentes", count: content[2].length, href: "/admin/faq", icon: ListChecks },
      { label: "Avaliações", count: content[3].length, href: "/admin/avaliacoes", icon: Star },
    ] : []),
  ];

  return (
    <AdminPage title="Visão geral">
      <section className="grid gap-4 rounded-2xl bg-brand-dark p-5 text-white shadow-sm sm:p-6 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand text-brand-dark">{catalogAllowed ? <ShoppingBag className="size-5" aria-hidden /> : <Globe2 className="size-5" aria-hidden />}</span>
            <h2 className="text-balance text-xl font-bold">{catalogAllowed ? "Loja online" : "Site institucional"}</h2>
            {store && <span className="rounded-lg bg-white/10 px-2.5 py-1.5 text-xs font-medium text-neutral-200">{store.enabled ? "Publicada" : "Oculta"}</span>}
          </div>
          <p className="mt-3 max-w-xl text-pretty text-sm text-neutral-300">
            {catalogAllowed ? "Acompanhe pedidos, estoque publicado e pagamentos registrados." : "Acesse as ferramentas de conteúdo e mídia do site."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {catalogAllowed && <Button href="/admin/catalogo/novo"><Plus className="size-4" aria-hidden />Novo produto</Button>}
          {ordersAllowed && <Button href="/admin/pedidos" variant="dark" className="border border-white/25 hover:bg-white/10"><ShoppingBag className="size-4" aria-hidden />Ver pedidos</Button>}
          {views && <Button href="/admin/metricas" variant="dark" className="border border-white/25 hover:bg-white/10"><ChartNoAxesCombined className="size-4" aria-hidden />Ver métricas</Button>}
          {!catalogAllowed && managesContent && <Button href="/admin/home"><Globe2 className="size-4" aria-hidden />Editar página inicial</Button>}
          {!catalogAllowed && !managesContent && managesMedia && <Button href="/admin/midia"><GalleryHorizontal className="size-4" aria-hidden />Abrir mídia</Button>}
        </div>
      </section>
      {(orders || products !== null) && (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {orders && <>
            <SummaryCard label="Pedidos gerados" value={number.format(orderCount)} detail="Últimos 14 dias" href="/admin/pedidos" icon={ShoppingBag} tone="bg-amber-100 text-amber-900" />
            <SummaryCard label="Aguardando confirmação" value={number.format(pending)} detail="Fila atual" href="/admin/pedidos?estado=PENDING" icon={Clock3} tone="bg-orange-100 text-orange-900" />
            <SummaryCard label="Pagamentos registrados" value={money(orders.paid)} detail="Últimos 14 dias" href="/admin/pedidos?pagamento=received" icon={CircleDollarSign} tone="bg-emerald-100 text-emerald-900" />
          </>}
          {products !== null && <SummaryCard label="Itens ativos" value={number.format(products)} detail="Produtos e combos" href="/admin/catalogo" icon={PackagePlus} tone="bg-sky-100 text-sky-900" />}
        </div>
      )}
      {orders && (
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
          <DashboardChart title="Pedidos por dia" rows={orders.daily} unit={["pedido gerado", "pedidos gerados"]} color="bg-amber-500" empty="Nenhum pedido foi gerado neste período." />
          <OrderQueue queue={orders.queue} />
        </div>
      )}
      {business && <section aria-labelledby="business-overview" className="grid gap-3 border-y border-indigo-100 py-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <AdminSectionTitle id="business-overview" icon={Activity} tone="indigo">Desempenho do mês</AdminSectionTitle>
          <div className="flex flex-wrap items-center gap-2">
            {business.low.length > 0 && <AdminBadge tone="rose">{business.low.length} com estoque baixo</AdminBadge>}
            <Button href={healthPath} variant="secondary" className="h-10">Ver saúde da loja<ArrowUpRight className="size-4" aria-hidden /></Button>
          </div>
        </div>
        <StoreProductRankings items={business.products.filter(item => item.quantity > 0)} limit={3} />
      </section>}
      {visibleLinks.length > 0 && <section aria-labelledby="dashboard-shortcuts">
        <h2 id="dashboard-shortcuts" className="mb-3 text-base font-bold">Atalhos</h2>
        <div className="flex flex-wrap gap-2">
          {visibleLinks.map(([label, href, Icon]) => (
            <Button key={href} href={href} variant="secondary" className="h-10"><Icon className="size-4" aria-hidden />{label}</Button>
          ))}
        </div>
      </section>}
      {(views || contentCounts.length > 0) && (
        <section aria-labelledby="website-overview" className="grid gap-3">
          <h2 id="website-overview" className="text-lg font-bold">Site institucional</h2>
          <div className={views && contentCounts.length > 0 ? "grid gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]" : "grid gap-4"}>
            {views && <DashboardChart title="Visualizações do site" rows={views} unit={["visualização", "visualizações"]} color="bg-sky-600" empty="Nenhuma visualização registrada neste período." />}
            {contentCounts.length > 0 && (
              <div className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm sm:p-5">
                <h3 className="text-base font-bold">Conteúdo do site</h3>
                <ul className="mt-3 divide-y divide-stone-100">
                  {contentCounts.map(({ label, count, href, icon: Icon }) => (
                    <li key={href}>
                      <Link href={href} className="flex min-h-10 items-center gap-2 rounded-lg px-2.5 text-sm font-medium hover:bg-brand/15 focus-visible:outline-2">
                        <Icon className="size-4 text-stone-600" aria-hidden /><span className="flex-1">{label}</span>
                        <strong className="tabular-nums">{number.format(count)}</strong>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>
      )}
      {(user.institutionalEmail || managesSite || managesContent || managesMedia) && <InstitutionalEmailCard email={user.institutionalEmail} />}
    </AdminPage>
  );
}
