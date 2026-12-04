
import { ProductPhoto } from "@/components/catalog/product-photo";
import { ProductBadges } from "@/components/catalog/product-badges";
import Link from "next/link";
import { AddToCart } from "@/components/catalog/cart-provider";
import { money, paymentLabel, paymentOptions, unitAmounts, type PaymentSettings, type Product } from "@/lib/catalog";

export function ProductPrice({ product, settings }: { product: Product; settings: PaymentSettings }) {
  const price = product.promotionPrice ?? product.price;
  const alternatives = paymentOptions(settings).flatMap(payment => {
    const { discount } = unitAmounts(product, settings, payment);
    return discount ? [{ payment, price: price - discount }] : [];
  });
  return (
    <div className="grid gap-0.5">
      {product.promotionPrice !== null && <s className="text-xs text-neutral-600">{money(product.price)}</s>}
      <strong className="text-xl font-extrabold text-brand-dark">{money(price)}</strong>
      {alternatives.map(alternative => (
        <span key={alternative.payment} className="text-xs font-medium text-neutral-700">
          {money(alternative.price)} no {paymentLabel(alternative.payment)}
        </span>
      ))}
    </div>
  );
}

export function ProductCard({ product, settings }: { product: Product; settings: PaymentSettings }) {
  const href = "/loja/" + product.slug;
  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white">
      <Link href={href} aria-label={"Ver " + product.name} className="relative block aspect-[4/3] overflow-hidden bg-neutral-100">
        <ProductPhoto imageUrl={product.imageUrl} alt={product.name} soldOut={product.stock === 0} showDefaultCover fill sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 24vw"
          className="object-cover transition duration-300 group-hover:scale-[1.04]" />
      </Link>
      <div className="flex flex-1 flex-col gap-3 p-3 sm:p-4">
        <ProductBadges product={product} />
        <div className="flex-1 space-y-1">
          <span className="block text-xs font-semibold text-neutral-600">{product.category}</span>
          <Link href={href} className="block font-bold leading-tight text-brand-dark hover:underline">{product.name}</Link>
          {product.summary && <p className="text-sm leading-snug text-neutral-700">{product.summary}</p>}
        </div>
        <ProductPrice product={product} settings={settings} />
        <AddToCart product={product} />
      </div>
    </article>
  );
}
