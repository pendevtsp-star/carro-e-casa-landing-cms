import { cn } from "@/lib/utils";
import type { Product } from "@/lib/catalog";

export function ProductBadges({ product }: { product: Product }) {
  const badges = [
    { show: product.isKit, label: "Combo", color: "bg-brand-dark text-white" },
    { show: product.promotionPrice !== null, label: "Oferta", color: "bg-brand text-brand-dark" },
    { show: product.featured, label: "Destaque", color: "bg-neutral-100 text-neutral-800" },
  ].filter(badge => badge.show);
  if (!badges.length) return null;

  return (
    <ul aria-label="Etiquetas do produto" className="flex flex-wrap gap-1.5">
      {badges.map(badge => (
        <li key={badge.label} className={cn("rounded-md px-2 py-1 text-xs font-bold leading-none", badge.color)}>
          {badge.label}
        </li>
      ))}
    </ul>
  );
}
