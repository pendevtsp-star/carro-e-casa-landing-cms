
import type { Metadata } from "next";
import Link from "next/link";
import { Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { CatalogPagination } from "@/components/catalog/catalog-pagination";
import { ProductCard } from "@/components/catalog/product-card";
import { Container } from "@/components/ui/container";
import { catalogProducts, catalogSettings, monthlyCatalogSales, publicProduct } from "@/lib/catalog-data";
import { normalizeRegion, type PaymentSettings, type Product } from "@/lib/catalog";

export const metadata: Metadata = { title: "Loja | Carro & Casa", description: "Veja produtos de cuidado para carro e casa, ofertas e kits da loja." };

function ProductGrid({ title, products, settings, id }: { title: string; products: Product[]; settings: PaymentSettings; id: string }) {
  if (!products.length) return null;
  return (
    <section className="space-y-4" aria-labelledby={id}>
      <h2 className="text-2xl font-extrabold tracking-tight text-brand-dark" id={id}>{title}</h2>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {products.map(product => <ProductCard key={product.id} product={product} settings={settings} />)}
      </div>
    </section>
  );
}

export default async function CatalogPage({ searchParams }: { searchParams: Promise<{ busca?: string; categoria?: string; promocao?: string; combo?: string; pagina?: string }> }) {
  const params = await searchParams;
  const search = typeof params.busca === "string" ? params.busca.slice(0, 100).trim() : "";
  const category = typeof params.categoria === "string" ? params.categoria.slice(0, 100) : "";
  const offers = params.promocao === "1";
  const combos = params.combo === "1";
  const selectedView = combos ? "combo" : offers ? "promocao" : "";
  const viewFilters = new URLSearchParams();
  if (offers) viewFilters.set("promocao", "1");
  if (combos) viewFilters.set("combo", "1");
  const clearFiltersUrl = viewFilters.size ? "/loja?" + viewFilters : "/loja";
  const now = new Date();
  const [settings, rows] = await Promise.all([
    catalogSettings(),
    catalogProducts(),
  ]);
  const products = rows.map(row => publicProduct(row, now));
  const categories = [...new Set(products.map(product => product.category))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const filtered = products.filter(product => (!offers || product.promotionPrice !== null)
    && (!combos || product.isKit) && (!category || product.category === category)
    && (!search || normalizeRegion(product.name + " " + product.code + " " + product.summary).includes(normalizeRegion(search))));
  const pageSize = 24;
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const requestPage = typeof params.pagina === "string" && /^\d+$/.test(params.pagina) ? Number(params.pagina) : 1;
  const page = Math.min(pages, Math.max(1, requestPage));
  const paginationQuery: Record<string, string> = {};
  if (search) paginationQuery.busca = search;
  if (category) paginationQuery.categoria = category;
  if (offers) paginationQuery.promocao = "1";
  if (combos) paginationQuery.combo = "1";
  const showShowcase = !search && !category && !selectedView && page === 1;
  const sales = showShowcase ? await monthlyCatalogSales(rows.map(row => row.id), now) : [];
  const byId = new Map(products.map(product => [product.id, product]));
  const bestSellers = sales.flatMap(sale => byId.get(sale.productId) ?? []);
  const featured = products.filter(product => product.featured);
  const fill = settings.monthlyHighlights ? bestSellers.filter(product => !product.featured && product.stock > 0) : [];
  const highlights = [...featured, ...fill].slice(0, 4);
  return (
    <>
      <section className="bg-brand-dark text-white">
        <Container className="grid gap-5 py-10 sm:py-14">
          <div className="h-1 w-12 rounded-full bg-brand" aria-hidden />
          <h1 className="text-4xl font-black tracking-tight sm:text-6xl">Loja Carro & Casa</h1>
          <p className="max-w-xl text-sm leading-relaxed text-white/80 sm:text-base">Escolha seus produtos e envie o pedido pelo WhatsApp. Retire na loja ou consulte a entrega para seu bairro.</p>
        </Container>
      </section>
      <Container className="grid gap-9 py-7 sm:gap-12 sm:py-9">
        <div className="grid gap-3">
          <nav aria-label="Vitrine da loja" className="flex flex-wrap gap-2">
            {[{ key: "", label: "Todos os produtos" }, { key: "promocao", label: "Promoções" }, { key: "combo", label: "Combos" }].map(view => (
              <Link key={view.label} href={view.key ? "/loja?" + view.key + "=1" : "/loja"}
                aria-current={selectedView === view.key ? "page" : undefined}
                className={cn("rounded-full px-4 py-2 text-sm font-bold",
                  selectedView === view.key ? "bg-brand-dark text-white" : "border border-neutral-200 bg-white")}>
                {view.label}
              </Link>
            ))}
          </nav>
          <form action="/loja" className="flex flex-wrap items-end gap-3 rounded-xl border border-neutral-200 bg-white p-4" aria-label="Filtrar produtos da loja">
            {offers && <input type="hidden" name="promocao" value="1" />}
            {combos && <input type="hidden" name="combo" value="1" />}
            <label className="grid min-w-44 flex-1 gap-1 text-sm font-bold text-brand-dark">
              Buscar produtos
              <input type="search" name="busca" defaultValue={search} placeholder="Nome ou código" className="h-11 rounded-md border border-neutral-300 bg-white px-3 font-normal" />
            </label>
            <label className="grid flex-1 gap-1 text-sm font-bold text-brand-dark sm:flex-none">
              Categoria
              <select name="categoria" defaultValue={category} className="h-11 rounded-md border border-neutral-300 bg-white px-3 font-normal">
                <option value="">Todas</option>
                {categories.map(item => <option key={item}>{item}</option>)}
              </select>
            </label>
            <button className="inline-flex h-11 items-center gap-2 rounded-md bg-brand px-4 text-sm font-bold text-brand-dark"><Search size={16} aria-hidden /> Buscar</button>
            {(search || category) && <Link href={clearFiltersUrl} className="px-2 py-2.5 text-sm font-medium underline">Limpar</Link>}
          </form>
          <CatalogPagination page={page} pages={pages} path="/loja" query={paginationQuery} position="top" />
        </div>
        {showShowcase && <>
          <ProductGrid id="destaques" title="Destaques" products={highlights} settings={settings} />
          <ProductGrid id="mais-vendidos" title="Mais vendidos do mês" products={bestSellers} settings={settings} />
        </>}
        <ProductGrid id="produtos-catalogo" title={combos ? "Combos" : offers ? "Produtos em promoção" : search || category ? "Resultados" : "Todos os produtos"} products={filtered.slice((page - 1) * pageSize, page * pageSize)} settings={settings} />
        <CatalogPagination page={page} pages={pages} path="/loja" query={paginationQuery} position="bottom" />
        {!filtered.length && <p className="rounded-xl bg-white p-6 text-neutral-700">{combos ? "Nenhum combo encontrado." : offers ? "Nenhuma oferta disponível para esta seleção." : "Nenhum produto encontrado."}</p>}
      </Container>
    </>
  );
}
