import Link from "next/link";
import { AlertTriangle, ArrowDownRight, ArrowUpRight, BarChart3, Calculator, Search } from "lucide-react";
import { AdminPage } from "@/components/admin/admin-page";
import { adminNameLink, adminPanel } from "@/components/admin/admin-controls";
import { AdminBadge, AdminMeasure, AdminSectionTitle, type AdminTone } from "@/components/admin/admin-visual";
import { FormInput, FormSelect } from "@/components/admin/form-input";
import { StoreMarkupDialog } from "@/components/admin/store-markup-dialog";
import { StoreMarkupForm } from "@/components/admin/store-markup-form";
import { Notification } from "@/components/admin/toast";
import { Button } from "@/components/ui/button";
import { requireCapability } from "@/lib/admin-auth";
import { money, normalizeRegion } from "@/lib/catalog";
import { prisma } from "@/lib/prisma";
import { pricingStatuses, reviewPricing, type PricingStatus } from "@/lib/store-pricing";

const path = "/admin/operacao/markup";
const pageSize = 25;
const percent = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 1 });
const statusStyle = {
  "na-meta": { label: "Na meta", tone: "emerald", bar: "bg-emerald-600" },
  "abaixo-meta": { label: "Abaixo da meta", tone: "amber", bar: "bg-amber-500" },
  "abaixo-minimo": { label: "Abaixo do mínimo", tone: "rose", bar: "bg-rose-600" },
  "sem-custo": { label: "Sem custo cadastrado", tone: "stone", bar: "bg-stone-500" },
} as const satisfies Record<PricingStatus, { label: string; tone: AdminTone; bar: string }>;

const pricingFields = {
  purchaseCost: true, purchaseFees: true, overhead: true, taxes: true, sellingFees: true, profitMargin: true,
} as const;

type RankRow = { id: string; name: string; margin: number };

export default async function MarkupPage({ searchParams }: {
  searchParams: Promise<{ busca?: string; produto?: string; situacao?: string; pagina?: string }>;
}) {
  await requireCapability("manageStore");
  const { busca, produto, situacao, pagina } = await searchParams;
  const term = typeof busca === "string" ? busca.trim().slice(0, 120) : "";
  const requested = typeof situacao === "string" ? situacao : "";
  const status = requested === "revisao" || pricingStatuses.some(item => item === requested) ? requested : "";
  const [products, product] = await Promise.all([
    prisma.catalogProduct.findMany({
      where: { archivedAt: null },
      select: { id: true, code: true, barcode: true, name: true, price: true, pricing: { select: pricingFields } },
      orderBy: [{ name: "asc" }, { id: "asc" }],
    }),
    typeof produto === "string" && /^[a-z0-9]{1,64}$/i.test(produto) ? prisma.catalogProduct.findUnique({
      where: { id: produto, archivedAt: null },
      select: { id: true, name: true, price: true, pricing: { select: { ...pricingFields, updatedAt: true } } },
    }) : null,
  ]);
  const rows = products.map(row => ({ ...row, ...reviewPricing(row.price, row.pricing) }));
  const counts = { "na-meta": 0, "abaixo-meta": 0, "abaixo-minimo": 0, "sem-custo": 0 };
  const ranked: RankRow[] = [];
  for (const row of rows) {
    counts[row.status]++;
    if (row.margin !== null) ranked.push({ id: row.id, name: row.name, margin: row.margin });
  }
  ranked.sort((a, b) => b.margin - a.margin);
  const rankingSize = Math.min(5, Math.ceil(ranked.length / 2));
  const best = ranked.slice(0, rankingSize);
  const worst = ranked.slice(Math.max(rankingSize, ranked.length - 5)).reverse();
  const rankScale = Math.max(0.01, ...[...best, ...worst].map(item => Math.abs(item.margin)));
  const normalized = normalizeRegion(term);
  const filtered = rows.filter(row => (
    (!normalized || normalizeRegion(row.name).includes(normalized) || row.code.toLowerCase().includes(term.toLowerCase()) || row.barcode === term)
    && (!status || (status === "revisao" ? row.status !== "na-meta" : row.status === status))
  ));
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const page = typeof pagina === "string" && /^[0-9]{1,6}$/.test(pagina) ? Math.max(1, Math.min(Number(pagina), pages)) : 1;
  const list = filtered.slice((page - 1) * pageSize, page * pageSize);
  const link = (productId?: string, nextPage = page, filter = status) => {
    const query = new URLSearchParams();
    if (term) query.set("busca", term);
    if (filter) query.set("situacao", filter);
    if (nextPage > 1) query.set("pagina", String(nextPage));
    if (productId) query.set("produto", productId);
    return path + (query.size ? "?" + query : "");
  };

  function rank(title: string, items: RankRow[], rising: boolean) {
    return <section className={adminPanel} aria-label={title}>
      <AdminSectionTitle icon={rising ? ArrowUpRight : ArrowDownRight} tone={rising ? "emerald" : "rose"}>{title}</AdminSectionTitle>
      {!items.length && <p className="text-sm text-stone-600">Cadastre mais custos para comparar as margens.</p>}
      <ol className="grid gap-3">{items.map(item => <li key={item.id} className="grid min-w-0 gap-1">
        <div className="flex items-start justify-between gap-2 text-sm">
          <Link href={link(item.id)} prefetch={false} scroll={false} className={adminNameLink + " min-w-0 break-words"}>{item.name}</Link>
          <strong className="shrink-0 tabular-nums">{percent.format(item.margin)}</strong>
        </div>
        <div aria-hidden className="h-2 overflow-hidden rounded-full bg-stone-100">
          <div className={"h-full rounded-full " + (item.margin < 0 ? "bg-rose-600" : rising ? "bg-emerald-600" : "bg-amber-500")}
            style={{ width: Math.abs(item.margin) / rankScale * 100 + "%" }} />
        </div>
      </li>)}</ol>
    </section>;
  }

  return <AdminPage title="Markup" appearance={{ tone: "violet", icon: Calculator }}
    description="Compare as margens da loja e revise a formação do preço de cada produto.">
    <dl className="grid gap-2 sm:grid-cols-3">
      <AdminMeasure label="Produtos avaliados" value={ranked.length} tone="violet" icon={Calculator} />
      <AdminMeasure label="Na meta de margem" value={counts["na-meta"]} tone="emerald" icon={ArrowUpRight} />
      <AdminMeasure label="Precisam de revisão" value={rows.length - counts["na-meta"]} tone="amber" icon={AlertTriangle} />
    </dl>
    <section className={adminPanel} aria-label="Situação dos preços">
      <AdminSectionTitle icon={BarChart3} tone="violet">Situação dos preços</AdminSectionTitle>
      <div className="grid gap-3 sm:grid-cols-2">{pricingStatuses.map(item => <Link key={item} href={link(undefined, 1, item) + "#markup-products"}
        className="grid gap-1.5 rounded-lg p-2 text-sm hover:bg-stone-50 focus-visible:outline-2">
        <span className="flex justify-between gap-3"><span>{statusStyle[item].label}</span><strong className="tabular-nums">{counts[item]}</strong></span>
        <span aria-hidden className="h-2 overflow-hidden rounded-full bg-stone-100">
          <span className={"block h-full rounded-full " + statusStyle[item].bar} style={{ width: counts[item] / Math.max(1, rows.length) * 100 + "%" }} />
        </span>
      </Link>)}</div>
    </section>
    <div className="grid min-w-0 gap-3 lg:grid-cols-2">
      {rank("Melhores margens estimadas", best, true)}
      {rank("Menores margens estimadas", worst, false)}
      <p className="text-sm text-stone-700 lg:col-span-2">Margens estimadas a partir do preço atual, do custo de aquisição e das despesas de venda cadastradas.</p>
    </div>
    <section id="markup-products" className={adminPanel + " scroll-mt-24"}>
      <AdminSectionTitle icon={Calculator} tone="violet">Produtos</AdminSectionTitle>
      <form action={path} className="flex flex-wrap items-end gap-2">
        <FormInput name="busca" label="Nome, código ou código de barras" defaultValue={term} className="min-w-0 flex-1 basis-48" />
        <FormSelect name="situacao" label="Situação" defaultValue={status} options={[
          { value: "", label: "Todas" }, { value: "revisao", label: "Precisam de revisão" },
          ...pricingStatuses.map(value => ({ value, label: statusStyle[value].label })),
        ]} />
        <Button type="submit" variant="secondary"><Search className="size-4" aria-hidden /> Buscar</Button>
        {(term || status) && <Button href={path + "#markup-products"} variant="secondary">Limpar</Button>}
      </form>
      <ul className="grid gap-1.5">{list.map(row => <li key={row.id} className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-lg border border-stone-200 bg-white p-3 hover:border-violet-300 hover:bg-violet-50">
        <div className="min-w-0 basis-52">
          <Link href={link(row.id)} prefetch={false} scroll={false} aria-haspopup="dialog" className={adminNameLink + " block break-words"}>{row.name}</Link>
          <p className="mt-0.5 text-xs text-stone-700">{row.code} · Venda {money(row.price)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {row.margin !== null && <strong className="text-sm tabular-nums">{percent.format(row.margin)}</strong>}
          <AdminBadge tone={statusStyle[row.status].tone}>{statusStyle[row.status].label}</AdminBadge>
        </div>
      </li>)}</ul>
      {!list.length && <p className="text-sm">Nenhum produto encontrado.</p>}
      <nav className="flex flex-wrap items-center justify-between gap-2" aria-label="Páginas de markup">
        <p className="text-sm">{filtered.length} produtos · Página {page} de {pages}</p>
        <div className="flex gap-2">
          {page > 1 && <Button href={link(undefined, page - 1) + "#markup-products"} variant="secondary">Anterior</Button>}
          {page < pages && <Button href={link(undefined, page + 1) + "#markup-products"} variant="secondary">Próxima</Button>}
        </div>
      </nav>
    </section>
    {produto && !product && <Notification message="Produto não encontrado." tone="warning" />}
    {product && <StoreMarkupDialog key={product.id} product={product.name} back={link()}>
      <StoreMarkupForm product={{ id: product.id, name: product.name, price: product.price }}
        initial={products.find(row => row.id === product.id)?.pricing ?? null} version={product.pricing?.updatedAt.toISOString() ?? ""} />
    </StoreMarkupDialog>}
  </AdminPage>;
}
