
import { ProductPhoto } from "@/components/catalog/product-photo";
import Link from "next/link";
import { notFound } from "next/navigation";
import { saveCatalogProduct } from "@/app/admin/catalog-actions";
import { AdminPage } from "@/components/admin/admin-page";
import { Alert } from "@/components/admin/alert";
import { CatalogKitFields } from "@/components/admin/catalog-kit-fields";
import { PromotionFields } from "@/components/admin/promotion-fields";
import { FormCheckbox, FormFile, FormInput, FormSelect, FormTextarea } from "@/components/admin/form-input";
import { Button } from "@/components/ui/button";
import { requireCapability } from "@/lib/admin-auth";
import { CurrencyInput } from "@/components/catalog/currency-input";
import { prisma } from "@/lib/prisma";
import { catalogCategoryNames } from "@/lib/catalog-data";
import { uncategorized } from "@/lib/catalog";
import { maxCatalogPhotos, maxCatalogUploadMb } from "@/lib/catalog-photo-limits";

export default async function ProductEditor({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; erro?: string }>;
}) {
  await requireCapability("manageCatalog");
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const [product, products, media, categories] = await Promise.all([
    id !== "novo" ? prisma.catalogProduct.findUnique({ where: { id, archivedAt: null }, include: { components: true } }) : null,
    prisma.catalogProduct.findMany({ where: { isKit: false, archivedAt: null }, select: { id: true, code: true, name: true }, orderBy: { name: "asc" } }),
    prisma.mediaAsset.findMany({ select: { url: true, originalName: true }, orderBy: { createdAt: "desc" } }),
    catalogCategoryNames(),
  ]);
  if (id !== "novo" && !product) notFound();
  const assets = [{ value: "", label: "Sem foto" }, ...media.map(asset => ({ value: asset.url, label: asset.originalName }))];
  if (product && !assets.some(asset => asset.value === product.imageUrl)) assets.push({ value: product.imageUrl, label: "Foto atual" });

  return (
    <AdminPage title={product ? "Editar " + product.name : "Cadastrar produto ou kit"} saved={query.saved === "1"}>
      <Link href="/admin/catalogo" className="w-fit text-sm font-bold underline">Voltar ao catálogo</Link>
      {query.erro && <Alert tone="warning">{query.erro}</Alert>}
      {query.saved && !product && <Alert tone="success">Item cadastrado. Volte à lista para editá-lo.</Alert>}
      <form action={saveCatalogProduct} className="grid items-start gap-5 rounded-xl border border-neutral-200 bg-white p-4 sm:grid-cols-2 sm:p-6">
        {product && <>
          <input type="hidden" name="id" value={product.id} />
          <input type="hidden" name="expectedStock" value={product.stock} />
          <input type="hidden" name="expectedActive" value={String(product.active)} />
          <input type="hidden" name="expectedCategory" value={product.category} />
          <input type="hidden" name="expectedPhotos" value={JSON.stringify([product.imageUrl, ...product.galleryImageUrls])} />
        </>}
        <h2 className="text-lg font-bold sm:col-span-2">Informações do item</h2>
        <FormInput label="Nome" name="name" defaultValue={product?.name} required />
        <FormInput label="Código" name="code" defaultValue={product?.code} required />
        <FormSelect label="Categoria" name="category" defaultValue={product?.category ?? uncategorized}
          options={categories.map(category => ({ value: category, label: category }))} />
        {product?.inventoryQuantity != null && <p className="rounded-md bg-neutral-100 p-3 text-sm text-neutral-800 sm:col-span-2">
          Quantidade no inventário de origem: <strong>{product.inventoryQuantity.toLocaleString("pt-BR")}</strong>. Defina abaixo o saldo disponível para pedidos online.
        </p>}
        <CurrencyInput label="Preço normal" name="price" cents={product?.price} required />
        <FormTextarea label="Descrição curta" name="summary" rows={2} defaultValue={product?.summary} required className="sm:col-span-2" />
        <FormTextarea label="Descrição completa" name="description" defaultValue={product?.description} required className="sm:col-span-2" />
        <fieldset className="grid items-start gap-4 rounded-lg border border-neutral-200 p-4 sm:col-span-2">
          <legend className="px-1 text-base font-bold">Fotos do produto</legend>
          <p className="text-sm text-neutral-700">Até {maxCatalogPhotos} fotos por item, incluindo a capa. Limite de {maxCatalogUploadMb} MB por envio.</p>
          {product && (
            <div className="flex items-center gap-3">
              <ProductPhoto imageUrl={product.imageUrl} alt={product.name} width={64} height={64} className="size-16 rounded-md object-cover" />
              <span className="text-sm text-neutral-700">{product.imageUrl ? "Capa atual" : "Sem foto cadastrada"}</span>
            </div>
          )}
          {product?.photoReference && <a href={product.photoReference} target="_blank" rel="noreferrer" className="w-fit text-sm font-bold underline">Consultar referência do fabricante</a>}
          {product?.inventoryQuantity != null && !product.photoReference && <a href={"https://www.google.com/search?" + new URLSearchParams({ tbm: "isch", q: product.name })} target="_blank" rel="noreferrer" className="w-fit text-sm font-bold underline">Buscar imagens deste item</a>}
          <div className="grid items-start gap-4 md:grid-cols-2">
            <FormSelect label="Capa da biblioteca" name="imageUrl" options={assets} defaultValue={product?.imageUrl} />
            <FormFile label="Enviar foto de capa" name="file" accept="image/jpeg,image/png,image/webp,image/avif" />
            <FormSelect label="Adicionar foto da biblioteca" name="galleryLibrary" options={assets} />
            <FormFile label="Enviar fotos adicionais" name="galleryFiles" accept="image/jpeg,image/png,image/webp,image/avif" multiple />
          </div>
          {Boolean(product?.galleryImageUrls.length) && (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {product?.galleryImageUrls.map((url, index) => (
                <li key={url} className="grid gap-2 rounded-lg border border-neutral-200 p-2">
                  <div className="relative aspect-square overflow-hidden rounded-md bg-neutral-100">
                    <ProductPhoto imageUrl={url} alt={"Foto adicional " + (index + 1)} fill sizes="(max-width: 640px) 40vw, 180px" className="object-contain" />
                  </div>
                  <label className="flex min-h-9 items-center gap-2 text-sm">
                    <input type="checkbox" name="removeGalleryPhoto" value={url} className="size-4 accent-brand" />
                    Remover foto {index + 1}
                  </label>
                </li>
              ))}
            </ul>
          )}
        </fieldset>
        <CatalogKitFields existingKind={product ? (product.isKit ? "kit" : "product") : null} products={products}
          initial={product?.components ?? []} stock={product?.stock ?? 0} />
        <FormCheckbox label="Disponível no catálogo" name="active" defaultChecked={product?.active} />
        <FormCheckbox label="Mostrar em Destaques" name="featured" defaultChecked={product?.featured} />
        <fieldset className="grid items-start gap-4 rounded-lg border border-neutral-200 p-4 sm:col-span-2 md:grid-cols-3">
          <legend className="px-1 text-base font-bold">Promoção</legend>
          <PromotionFields product={product} />
        </fieldset>
        <fieldset className="grid gap-3 rounded-lg border border-neutral-200 p-4 sm:col-span-2">
          <legend className="px-1 font-bold">Descontos por pagamento</legend>
          <p className="text-sm text-neutral-700">Estas opções valem quando as regras gerais e da categoria deixam a decisão para o produto.{" "}
            <Link href="/admin/catalogo/regras" className="font-semibold underline">Ver regras de desconto</Link></p>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormCheckbox label="Aplica desconto Pix" name="pixDiscount" defaultChecked={product?.pixDiscount} />
            <FormCheckbox label="Aplica desconto no cartão à vista" name="cardDiscount" defaultChecked={product?.cardDiscount} />
          </div>
          <FormCheckbox label="Acumula com a promoção" name="stackDiscount" defaultChecked={product?.stackDiscount} />
        </fieldset>
        <div><Button type="submit">Salvar item</Button></div>
      </form>
    </AdminPage>
  );
}
