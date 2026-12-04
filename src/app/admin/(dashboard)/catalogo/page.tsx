
import Link from "next/link";
import { saveCatalogDiscounts } from "@/app/admin/catalog-actions";
import { AdminPage } from "@/components/admin/admin-page";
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
  await requireCapability("manageCatalog");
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
    OR: search ? [{ name: match }, { code: match }] : undefined,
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
    <AdminPage title="Catálogo" description="Cadastre produtos e kits, defina o estoque online e programe promoções." saved={query.saved === "1"}>
      <div className="flex flex-wrap items-center gap-3">
        <Button href="/admin/catalogo/novo">Novo produto ou kit</Button>
        <Button href="/admin/catalogo/categorias" variant="secondary">Categorias</Button>
        <Button href="/admin/catalogo/promocoes" variant="secondary">Promoções</Button>
        <Button href="/admin/catalogo/cupons" variant="secondary">Cupons</Button>
        <Button href="/admin/catalogo/regras" variant="secondary">Regras de desconto</Button>
        <Button href="/admin/catalogo/configuracoes" variant="secondary">Pagamento e entrega</Button>
        {settings.enabled && <Link href="/loja" className="text-sm font-bold underline">Abrir loja</Link>}
      </div>
      {(total > 0 || Boolean(search || category || photo)) && <CatalogBulkVisibility />}
      {query.erro && <Alert tone="warning">{query.erro}</Alert>}
      {!!categories.length && (
        <form className="flex flex-wrap items-end gap-3" action="/admin/catalogo">
          <FormInput label="Nome ou código" name="busca" type="search" defaultValue={search} />
          <FormSelect label="Categoria" name="categoria" defaultValue={category} options={[
            { value: "", label: "Todas" }, ...categories.map(name => ({ value: name, label: name })),
          ]} />
          <FormSelect label="Foto" name="foto" defaultValue={photo} options={[
            { value: "", label: "Todas" }, { value: "com", label: "Com foto" }, { value: "sem", label: "Sem foto" },
          ]} />
          <CatalogSortSelect value={sort.value} options={[...catalogOrderOptions]} />
          <Button type="submit" variant="secondary">Buscar</Button>
          {(search || category || photo) && <Link href={clearFilters} className="self-center text-sm underline">Limpar</Link>}
        </form>
      )}
      {!!categories.length && <p className="text-sm text-neutral-700">{total} {total === 1 ? "item encontrado" : "itens encontrados"}</p>}
      {!products.length ? <Alert>{search || category || photo ? "Nenhum produto encontrado." : "Cadastre o primeiro produto para montar o catálogo."}</Alert> : (
        <div className="grid gap-4 rounded-xl border border-neutral-200 bg-white p-4 sm:p-6">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead><tr className="border-b border-neutral-200">
                <th scope="col" className="py-2 pr-3">Selecionar</th><th scope="col">Item</th><th scope="col" className="px-2">Preço</th><th scope="col" className="px-2">Promoção</th><th scope="col" className="px-2">Saldo online</th><th scope="col" className="px-2">Visibilidade</th>
              </tr></thead>
              <tbody className="divide-y divide-neutral-100">
                {products.map(product => {
                  const view = publicProduct(product, now);
                  const promotion = promotionStatus(product, now);
                  return <tr key={product.id}>
                    <td className="py-3"><input type="checkbox" name="product" form="catalog-discounts" value={product.id} aria-label={"Selecionar " + product.name} className="size-4 accent-brand" /></td>
                    <td className="py-2 pr-3">
                      <div className="flex min-w-48 items-center gap-3">
                        <ProductPhoto imageUrl={product.imageUrl} alt="" width={48} height={48} className="size-12 shrink-0 rounded-md border border-neutral-200 bg-white object-contain" />
                        <div>
                          <Link href={"/admin/catalogo/" + product.id} className="font-bold underline">{product.name}</Link>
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
                      {product.isKit ? <span title="Saldo calculado pelos componentes do kit">{view.stock}</span>
                        : <CatalogStockEdit id={product.id} name={product.name} stock={view.stock} />}
                      {product.inventoryQuantity != null && <p className="whitespace-nowrap text-xs text-neutral-600">Inventário: {product.inventoryQuantity}</p>}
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
