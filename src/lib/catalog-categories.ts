import { normalizeRegion, uncategorized } from "@/lib/catalog";
import { CatalogError } from "@/lib/catalog-orders";
import { prisma } from "@/lib/prisma";

export type CategoryRemoval = "move" | "archive";

export async function writeCatalogCategory(name: string, currentName?: string) {
  const key = normalizeRegion(name);
  if (currentName === uncategorized || key === normalizeRegion(uncategorized)) {
    throw new CatalogError("Sem categoria é uma categoria fixa.");
  }
  const duplicate = await prisma.catalogCategory.findUnique({ where: { key } });
  if (duplicate && duplicate.name !== currentName) throw new CatalogError("Já existe uma categoria com esse nome.");
  if (!currentName) return prisma.catalogCategory.create({ data: { name, key } });

  const changed = await prisma.catalogCategory.updateMany({ where: { name: currentName }, data: { name, key } });
  if (!changed.count) throw new CatalogError("A categoria mudou. Atualize a lista e tente novamente.");
}

export async function removeCatalogCategory(name: string, operation: CategoryRemoval, expectedCount: number) {
  if (name === uncategorized) throw new CatalogError("Sem categoria é uma categoria fixa.");

  return prisma.$transaction(async tx => {
    // Block new product references while checking and moving the affected items.
    const existing = await tx.$queryRaw<{ name: string }[]>`
      SELECT "name" FROM "CatalogCategory" WHERE "name" = ${name} FOR UPDATE
    `;
    if (!existing.length) throw new CatalogError("A categoria mudou. Atualize a lista e tente novamente.");

    const items = await tx.catalogProduct.updateMany({
      where: { category: name, archivedAt: null },
      data: { category: uncategorized, ...(operation === "archive" ? { archivedAt: new Date() } : {}) },
    });
    if (items.count !== expectedCount) {
      throw new CatalogError("A quantidade de itens mudou. Atualize a lista e confirme novamente.");
    }
    await tx.catalogCategory.delete({ where: { name } });
  });
}
