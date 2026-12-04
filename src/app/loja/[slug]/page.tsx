
import type { Metadata } from "next";
import { ProductGallery } from "@/components/catalog/product-gallery";
import { ProductBadges } from "@/components/catalog/product-badges";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { AddToCart } from "@/components/catalog/cart-provider";
import { ProductPrice } from "@/components/catalog/product-card";
import { Container } from "@/components/ui/container";
import { catalogDetail, catalogEnabled, catalogSettings, catalogSummary, publicProduct } from "@/lib/catalog-data";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const product = await catalogEnabled() ? await catalogDetail(slug) : null;
  return product ? { title: product.name + " | Carro & Casa", description: catalogSummary(product.summary) || undefined } : {};
}

export default async function ProductPage({ params }: Props) {
  const { slug } = await params;
  const [product, settings] = await Promise.all([catalogDetail(slug), catalogSettings()]);
  if (!product || !settings.enabled) notFound();
  const view = publicProduct(product, new Date());
  const description = catalogSummary(product.description);
  const hasDetails = description && description !== product.name && description !== view.summary;
  return (
    <Container className="grid gap-5 py-7 sm:py-10">
      <Link href="/loja" className="inline-flex w-fit items-center gap-2 text-sm font-bold text-brand-dark hover:underline"><ArrowLeft size={16} aria-hidden /> Voltar à loja</Link>
      <div className="grid overflow-hidden rounded-2xl border border-neutral-200 bg-white md:grid-cols-2">
        <ProductGallery photos={[...new Set([view.imageUrl, ...product.galleryImageUrls].filter(Boolean))]} name={view.name} soldOut={view.stock === 0} />
        <div className="grid content-center gap-5 p-6 sm:p-9">
          <div className="grid gap-2">
            <p className="text-sm font-semibold text-neutral-600">{view.category} · {view.code}</p>
            <h1 className="text-3xl font-black tracking-tight text-brand-dark sm:text-5xl">{view.name}</h1>
            <ProductBadges product={view} />
            {view.summary && <p className="text-neutral-700">{view.summary}</p>}
          </div>
          <ProductPrice product={view} settings={settings} />
          <AddToCart product={view} />
        </div>
      </div>
      {(hasDetails || product.isKit) && (
        <section className="grid gap-3 rounded-2xl border border-neutral-200 bg-white p-6 sm:p-8">
          {hasDetails && <>
            <h2 className="text-xl font-bold text-brand-dark">Descrição</h2>
            <p className="whitespace-pre-line text-neutral-700">{description}</p>
          </>}
          {product.isKit && <>
            <h2 className="text-lg font-bold">Itens do kit</h2>
            <ul className="list-disc pl-5 text-neutral-700">
              {product.components.map(part => <li key={part.productId}>{part.quantity} × {part.product.name}</li>)}
            </ul>
          </>}
        </section>
      )}
    </Container>
  );
}
