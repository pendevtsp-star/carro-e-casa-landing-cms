
import { cache } from "react";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@/generated/prisma/client";
import { promotionStatus, storeMonthStart } from "@/lib/catalog-promotions";
import type { Product } from "@/lib/catalog";
import { onlineAvailable } from "@/lib/store-stock";

export const catalogSettings = cache(async () => (
  await prisma.catalogSetting.findUnique({ where: { id: "main" } })
  ?? {
    id: "main", monthlyHighlights: false, pickupLeadTime: null, deliveryLeadTime: null, enabled: false,
    pixEnabled: false, cardEnabled: false, debitEnabled: false, installmentsEnabled: false, maxInstallments: 2,
    minimumInstallment: 5000, pixRate: 0, cardRate: 0,
    pixAllProducts: false, cardAllProducts: false, paymentPromotionStack: null,
  }
));

export const catalogEnabled = cache(async () => {
  try {
    return (await catalogSettings()).enabled;
  } catch {
    return false;
  }
});

export const productInclude = {
  components: { include: { product: { select: { active: true, archivedAt: true, stock: true, physicalStock: true, reservedStock: true, name: true } } } },
  categoryRecord: { select: { pixRate: true, cardRate: true, paymentPromotionStack: true } },
} satisfies Prisma.CatalogProductInclude;

export type LoadedProduct = Prisma.CatalogProductGetPayload<{ include: typeof productInclude }>;

export function catalogSummary(summary: string) {
  const text = summary.trim();
  return /^unidade no inventário\s*:/i.test(text) ? "" : text;
}

export function publicProduct(product: LoadedProduct, now: Date): Product {
  const inPromotion = promotionStatus(product, now) === "active";
  const stock = product.isKit
    ? product.components.reduce((available, part) => Math.min(available, part.product.active && !part.product.archivedAt ? Math.floor(onlineAvailable(part.product) / part.quantity) : 0), product.components.length ? Infinity : 0)
    : onlineAvailable(product);
  return {
    id: product.id, slug: product.slug, code: product.code, name: product.name,
    category: product.category, summary: catalogSummary(product.summary), imageUrl: product.imageUrl,
    price: product.price, stock, featured: product.featured, isKit: product.isKit,
    promotionPrice: inPromotion ? product.promotionPrice : null,
    pixDiscount: product.pixDiscount, cardDiscount: product.cardDiscount, stackDiscount: product.stackDiscount,
    categoryPaymentRule: product.categoryRecord,
  };
}

export const catalogProducts = cache(() => prisma.catalogProduct.findMany({
  where: { active: true, archivedAt: null }, include: productInclude, orderBy: { name: "asc" },
}));

export const catalogDetail = cache((slug: string) => prisma.catalogProduct.findFirst({
  where: { slug, active: true, archivedAt: null }, include: productInclude,
}));

export async function monthlyCatalogSales(productIds: string[], now: Date) {
  if (!productIds.length) return [];
  return prisma.catalogOrderLine.groupBy({
    by: ["productId"],
    where: {
      productId: { in: productIds },
      order: { status: "CONFIRMED", confirmedAt: { gte: storeMonthStart(now), lte: now } },
    },
    _sum: { quantity: true },
    orderBy: [{ _sum: { quantity: "desc" } }, { productId: "asc" }],
    take: 4,
  });
}

export const catalogCategoryGroups = cache(() => prisma.catalogProduct.groupBy({
  by: ["category", "active"],
  where: { archivedAt: null },
  _count: { _all: true },
}));

export const catalogCategoryNames = cache(async () => {
  const categories = await prisma.catalogCategory.findMany({ select: { name: true } });
  return categories.map(category => category.name).sort((a, b) => a.localeCompare(b, "pt-BR"));
});
