import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

export class StoreError extends Error {}

export const maxPhysicalStock = 1_000_000;

export function onlineAvailable(product: { stock: number; physicalStock: number | null }) {
  return Math.min(product.stock, product.physicalStock ?? product.stock);
}

type Count = { id: string; expected: number | null; quantity: number };

export async function savePhysicalCounts(counts: Count[], note: string, operator: string) {
  await prisma.$transaction(async tx => {
    for (const count of [...counts].sort((a, b) => a.id.localeCompare(b.id))) {
      if (count.expected === count.quantity) continue;
      const product = await tx.catalogProduct.updateMany({
        where: { id: count.id, archivedAt: null, isKit: false, physicalStock: count.expected },
        data: { physicalStock: count.quantity },
      });
      if (!product.count) {
        throw new StoreError("O estoque mudou durante a conferência. Atualize a lista e confira as quantidades novamente.");
      }
      await tx.storeStockMovement.create({ data: {
        productId: count.id, kind: "COUNT", difference: count.quantity - (count.expected ?? 0),
        balance: count.quantity, note, operator,
      } });
    }
  }, { timeout: 30_000 });
}

export async function moveCounterStock(
  tx: Prisma.TransactionClient,
  parts: { id: string; name: string; quantity: number }[],
  operation: { kind: "COUNTER_SALE" | "COUNTER_RETURN"; reference: string; operator: string; note?: string },
) {
  const sale = operation.kind === "COUNTER_SALE";
  for (const part of parts) {
    const difference = sale ? -part.quantity : part.quantity;
    const [updated] = await tx.catalogProduct.updateManyAndReturn({
      where: {
        id: part.id, isKit: false,
        ...(sale ? { archivedAt: null, physicalStock: { gte: part.quantity } }
          : { physicalStock: { not: null, lte: 2_147_483_647 - part.quantity } }),
      },
      data: { physicalStock: { increment: difference } },
      select: { physicalStock: true },
    });
    if (updated?.physicalStock == null) {
      throw new StoreError(sale ? "Saldo físico insuficiente para " + part.name + "."
        : "Confira o estoque de " + part.name + " antes de registrar a devolução.");
    }
    await tx.storeStockMovement.create({ data: {
      ...operation, productId: part.id, difference, balance: updated.physicalStock,
    } });
  }
}
