
import Link from "next/link";
import { ArrowUpRight, Pencil, Plus, Search, X } from "lucide-react";
import { saveCatalogDiscounts } from "@/app/admin/catalog-actions";
import { AdminPage } from "@/components/admin/admin-page";
import { adminAction, adminNameLink, adminPanel } from "@/components/admin/admin-controls";
import { Alert } from "@/components/admin/alert";
import { CatalogBulkVisibility } from "@/components/admin/catalog-bulk-visibility";
import { CatalogSortSelect } from "@/components/admin/catalog-sort-select";
import { CatalogPromotionDialog } from "@/components/admin/catalog-promotion-dialog";
import { PromotionBadge } from "@/components/admin/promotion-badge";
import { CatalogStockEdit, CatalogVisibility } from "@/components/admin/catalog-quick-edit";
import { ProductPhoto } from "@/components/catalog/product-photo";
import { CatalogPagination } from "@/components/catalog/catalog-pagination";
import { FormCheckbox, FormInput, FormSelect } from "@/components/admin/form-input";
import { Button } from "@/components/ui/button";
import { requireCapability } from "@/lib/admin-auth";
import { can } from "@/lib/admin-permissions";
import { promotionStatus } from "@/lib/catalog-promotions";
import { money } from "@/lib/catalog";
import { catalogCategoryNames, catalogSettings, productInclude, publicProduct } from "@/lib/catalog-data";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@/generated/prisma/client";

const catalogOrderOptions = [
  { value: "nome-asc", label: "Nome · A a Z", orderBy: { name: "asc" } },
  { value: "nome-desc", label: "Nome · Z a A", orderBy: { name: "desc" } },
  { value: "preco-asc", label: "Preço normal · menor primeiro", orderBy: { price: "asc" } },
  { value: "preco-desc", label: "Preço normal · maior primeiro", orderBy: { price: "desc" } },
] as const satisfies ReadonlyArray<{ value: string; label: string; orderBy: Prisma.CatalogProductOrderByWithRelationInput }>;

export default async function AdminCatalog({ searchParams }: {
  searchParams: Promise<{ saved?: string; erro?: string; busca?: string; categoria?: string; foto?: string; ordenacao?: string; pagina?: string }>;
}) {
  const user = await requireCapability("manageCatalog");
  const [query, settings, categories] = await Promise.all([searchParams, catalogSettings(), catalogCategoryNames()]);
  const search = typeof query.busca === "string" ? query.busca.trim().slice(0, 120) : "";
  const category = typeof query.categoria === "string" && categories.includes(query.categoria) ? query.categoria : "";
  const photo = query.foto === "com" || query.foto === "sem" ? query.foto : "";
  const defaultOrder = catalogOrderOptions[0];
  const sort = catalogOrderOptions.find(option => option.value === query.ordenacao) ?? defaultOrder;
  const match: Prisma.StringFilter = { contains: search.replace(/[\\%_]/g, "\\$&"), mode: "insensitive" };
  const where: Prisma.CatalogProductWhereInput = {
    category: category || undefined,
    archivedAt: null,
    imageUrl: photo === "com" ? { not: "" } : photo === "sem" ? "" : undefined,
    OR: search ? [{ name: match }, { code: match }, { barcode: search }] : undefined,
  };
  const total = await prisma.catalogProduct.count({ where });
  const pageSize = 50;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const requestPage = typeof query.pagina === "string" && /^\d+$/.test(query.pagina) ? Number(query.pagina) : 1;
  const page = Math.min(pages, Math.max(1, requestPage));
  const products = await prisma.catalogProduct.findMany({
    where, include: productInclude, orderBy: [sort.orderBy, { code: "asc" }],
    skip: (page - 1) * pageSize, take: pageSize,
  });
  const paginationQuery: Record<string, string> = {};
  if (search) paginationQuery.busca = search;
  if (category) paginationQuery.categoria = category;
  if (photo) paginationQuery.foto = photo;
  if (sort !== defaultOrder) paginationQuery.ordenacao = sort.value;
  const clearFilters = sort === defaultOrder ? "/admin/catalogo" : "/admin/catalogo?ordenacao=" + sort.value;
  const now = new Date();
  return (
    <AdminPage title="Produtos e estoque" description="Gerencie produtos, kits, preços e saldo para venda online." saved={query.saved === "1"} actions={<>
      <Button href="/admin/catalogo/novo"><Plus className="size-4" aria-hidden /> Novo produto ou kit</Button>
      {can(user.role, "manageStore") && <Button href="/admin/operacao/estoque" variant="secondary">Estoque físico</Button>}
      {settings.enabled && <Button href="/loja" variant="secondary">Abrir loja <ArrowUpRight className="size-4" aria-hidden /></Button>}
    </>}>
      {query.erro && <Alert tone="warning">{query.erro}</Alert>}
      {!!categories.length && (
        <form className={adminPanel} action="/admin/catalogo">
          <div className="grid items-end gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,2fr)_minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1.5fr)]">
            <FormInput label="Nome ou código" name="busca" type="search" defaultValue={search} placeholder="Buscar no catálogo" />
            <FormSelect label="Categoria" name="categoria" defaultValue={category} options={[
              { value: "", label: "Todas" }, ...categories.map(name => ({ value: name, label: name })),
            ]} />
            <FormSelect label="Foto" name="foto" defaultValue={photo} options={[
              { value: "", label: "Todas" }, { value: "com", label: "Com foto" }, { value: "sem", label: "Sem foto" },
            ]} />
            <CatalogSortSelect value={sort.value} options={[...catalogOrderOptions]} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" variant="secondary"><Search className="size-4" aria-hidden /> Buscar</Button>
            {(search || category || photo) && <Link href={clearFilters} className={adminAction}><X className="size-4" aria-hidden /> Limpar filtros</Link>}
          </div>
        </form>
      )}
      {!!categories.length && <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-semibold text-stone-700 tabular-nums">{total.toLocaleString("pt-BR")} {total === 1 ? "item encontrado" : "itens encontrados"}</p>
        {(total > 0 || Boolean(search || category || photo)) && <CatalogBulkVisibility />}
      </div>}
      {!products.length ? <Alert>{search || category || photo ? "Nenhum produto encontrado." : "Cadastre o primeiro produto para montar o catálogo."}</Alert> : (
        <div className={adminPanel}>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead><tr className="border-b border-line bg-background text-stone-700">
                <th scope="col" className="py-2 pr-3">Selecionar</th><th scope="col">Item</th><th scope="col" className="px-2">Preço</th><th scope="col" className="px-2">Promoção</th><th scope="col" className="px-2">Saldo online</th><th scope="col" className="px-2">Visibilidade</th>
              </tr></thead>
              <tbody className="divide-y divide-neutral-100">
                {products.map(product => {
                  const view = publicProduct(product, now);
                  const promotion = promotionStatus(product, now);
                  return <tr key={product.id} className="hover:bg-brand/5 focus-within:bg-brand/5">
                    <td className="py-3"><input type="checkbox" name="product" form="catalog-discounts" value={product.id} aria-label={"Selecionar " + product.name} className="size-4 accent-brand" /></td>
                    <td className="py-2 pr-3">
                      <div className="flex min-w-48 items-center gap-3">
                        <ProductPhoto imageUrl={product.imageUrl} alt="" width={48} height={48} className="size-12 shrink-0 rounded-md border border-neutral-200 bg-white object-contain" />
                        <div>
                          <Link href={"/admin/catalogo/" + product.id} className={adminNameLink}>
                            <span className="break-words">{product.name}</span><Pencil className="size-3.5 shrink-0 text-stone-500" aria-hidden />
                          </Link>
                          <p className="text-xs text-neutral-600">{product.code} · {product.isKit ? "Kit" : product.category}</p>
                        </div>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-2">
                      {view.promotionPrice !== null && <s className="mr-2 text-xs text-neutral-600">{money(view.price)}</s>}
                      {money(view.promotionPrice ?? view.price)}
                    </td>
                    <td className="px-2">
                      <div className="grid justify-items-start gap-1">
                        <PromotionBadge status={promotion} />
                        <CatalogPromotionDialog id={product.id} name={product.name} price={product.price}
                          promotionPrice={product.promotionPrice} promotionStart={product.promotionStart}
                          promotionEnd={product.promotionEnd} stackDiscount={product.stackDiscount} />
                      </div>
                    </td>
                    <td className="px-2">
                      {product.isKit ? <span title="Saldo calculado pelos componentes do kit">{view.stock}</span> : (
                        <div className="grid justify-items-start gap-1 whitespace-nowrap">
                          {product.physicalStock !== null && <p className="text-xs font-semibold">{view.stock} disponíveis</p>}
                          <div className="flex items-center gap-1.5">
                            {product.physicalStock !== null && <span className="text-xs text-neutral-600">Limite</span>}
                            <CatalogStockEdit id={product.id} name={product.name} stock={product.stock} />
                          </div>
                          {product.physicalStock !== null
                            ? <p className="text-xs text-neutral-600">Físico: {product.physicalStock}</p>
                            : product.inventoryQuantity !== null && <p className="text-xs text-neutral-600">Inventário: {product.inventoryQuantity}</p>}
                        </div>
                      )}
                    </td>
                    <td className="px-2"><CatalogVisibility id={product.id} name={product.name} active={product.active} /></td>
                  </tr>;
                })}
              </tbody>
            </table>
          </div>
          <form id="catalog-discounts" action={saveCatalogDiscounts}>
            <fieldset className="grid gap-3 rounded-lg border border-neutral-200 p-4">
              <legend className="px-1 font-bold">Editar descontos em lote</legend>
              <p className="text-sm text-neutral-700">As regras abaixo substituem as regras dos itens selecionados.</p>
              <div className="grid gap-3 sm:grid-cols-3">
                <FormCheckbox label="Pix" name="pixDiscount" />
                <FormCheckbox label="Cartão à vista" name="cardDiscount" />
                <FormCheckbox label="Acumula com promoção" name="stackDiscount" />
              </div>
              <div><Button type="submit" variant="secondary">Aplicar aos selecionados</Button></div>
            </fieldset>
          </form>
        </div>
      )}
      <CatalogPagination page={page} pages={pages} path="/admin/catalogo" query={paginationQuery} />
    </AdminPage>
  );
}
