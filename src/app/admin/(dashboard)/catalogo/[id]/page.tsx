
import Link from "next/link";
import { ArrowLeft, ArrowUpRight, Image as ImageIcon, SlidersHorizontal } from "lucide-react";
import { notFound } from "next/navigation";
import { saveCatalogProduct } from "@/app/admin/catalog-actions";
import { AdminPage } from "@/components/admin/admin-page";
import { adminAction, adminPanel } from "@/components/admin/admin-controls";
import { Alert } from "@/components/admin/alert";
import { CatalogKitFields } from "@/components/admin/catalog-kit-fields";
import { CatalogPhotoRemoval } from "@/components/admin/catalog-photo-removal";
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
    <AdminPage title={product ? product.name : "Cadastrar produto ou kit"} saved={query.saved === "1"} actions={
      <Button href="/admin/catalogo" variant="secondary"><ArrowLeft className="size-4" aria-hidden /> Voltar ao catálogo</Button>
    }>
      {query.erro && <Alert tone="warning">{query.erro}</Alert>}
      {query.saved && !product && <Alert tone="success">Item cadastrado. Volte à lista para editá-lo.</Alert>}
      <form action={saveCatalogProduct} className={adminPanel + " items-start gap-y-5 sm:grid-cols-2"}>
        {product && <>
          <input type="hidden" name="id" value={product.id} />
          <input type="hidden" name="expectedStock" value={product.stock} />
          <input type="hidden" name="expectedActive" value={String(product.active)} />
          <input type="hidden" name="expectedCategory" value={product.category} />
          <input type="hidden" name="expectedPhotos" value={JSON.stringify([product.imageUrl, ...product.galleryImageUrls])} />
        </>}
        <h2 className="text-lg font-bold sm:col-span-2">Informações do item</h2>
        <FormInput label="Nome" name="name" defaultValue={product?.name} required />
        <FormInput label="Código interno" name="code" defaultValue={product?.code} required />
        <FormInput label="Código de barras" name="barcode" inputMode="numeric" maxLength={30} defaultValue={product?.barcode ?? ""} />
        <FormInput label="Unidade de venda" name="inventoryUnit" maxLength={12} defaultValue={product?.inventoryUnit ?? "UN"} placeholder="UN, CX, L" />
        <FormSelect label="Categoria" name="category" defaultValue={product?.category ?? uncategorized}
          options={categories.map(category => ({ value: category, label: category }))} />
        <CurrencyInput label="Preço normal" name="price" cents={product?.price} required />
        <CatalogKitFields existingKind={product ? (product.isKit ? "kit" : "product") : null} products={products}
          initial={product?.components ?? []} stock={product?.stock ?? 0} />
        <FormTextarea label="Descrição curta" name="summary" rows={2} defaultValue={product?.summary} className="sm:col-span-2" />
        <FormTextarea label="Descrição completa" name="description" defaultValue={product?.description} className="sm:col-span-2" />
        <fieldset className="grid items-start gap-4 rounded-lg border border-neutral-200 p-4 sm:col-span-2">
          <legend className="px-1 text-base font-bold">Fotos do produto</legend>
          <p className="text-sm text-neutral-700">Até {maxCatalogPhotos} fotos por item, incluindo a capa. Limite de {maxCatalogUploadMb} MB por envio.</p>
          {product && <CatalogPhotoRemoval key={JSON.stringify([product.imageUrl, ...product.galleryImageUrls])}
            id={product.id} cover={product.imageUrl} gallery={product.galleryImageUrls} />}
          {product?.photoReference && <a href={product.photoReference} target="_blank" rel="noreferrer" className={adminAction}><ArrowUpRight className="size-4" aria-hidden /> Consultar referência do fabricante</a>}
          {product?.inventoryQuantity != null && !product.photoReference && <a href={"https://www.google.com/search?" + new URLSearchParams({ tbm: "isch", q: product.name })} target="_blank" rel="noreferrer" className={adminAction}><ImageIcon className="size-4" aria-hidden /> Buscar imagens deste item</a>}
          <div className="grid items-start gap-4 md:grid-cols-2">
            <FormSelect key={product?.imageUrl || "sem-capa"} label="Capa da biblioteca" name="imageUrl"
              options={product?.imageUrl ? assets.filter(asset => asset.value) : assets} defaultValue={product?.imageUrl} />
            <FormFile label="Enviar foto de capa" name="file" accept="image/jpeg,image/png,image/webp,image/avif" />
            <FormSelect label="Adicionar foto da biblioteca" name="galleryLibrary" options={assets} />
            <FormFile label="Enviar fotos adicionais" name="galleryFiles" accept="image/jpeg,image/png,image/webp,image/avif" multiple />
          </div>
        </fieldset>
        <FormCheckbox label="Disponível no catálogo" name="active" defaultChecked={product?.active} />
        <FormCheckbox label="Mostrar em Destaques" name="featured" defaultChecked={product?.featured} />
        <fieldset className="grid items-start gap-4 rounded-lg border border-neutral-200 p-4 sm:col-span-2 md:grid-cols-3">
          <legend className="px-1 text-base font-bold">Promoção</legend>
          <PromotionFields product={product} />
        </fieldset>
        <fieldset className="grid gap-3 rounded-lg border border-neutral-200 p-4 sm:col-span-2">
          <legend className="px-1 font-bold">Descontos por pagamento</legend>
          <p className="text-sm text-neutral-700">Estas opções valem quando as regras gerais e da categoria deixam a decisão para o produto.</p>
          <Link href="/admin/catalogo/regras" className={adminAction}><SlidersHorizontal className="size-4" aria-hidden /> Ver regras de desconto</Link>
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
