import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

export class StoreError extends Error {}

export const maxPhysicalStock = 1_000_000;

type PhysicalBalance = { physicalStock: number | null; reservedStock: number };

export function physicalAvailable(product: PhysicalBalance) {
  return product.physicalStock === null ? null : product.physicalStock - product.reservedStock;
}

export function onlineAvailable(product: PhysicalBalance & { stock: number }) {
  return Math.min(product.stock, physicalAvailable(product) ?? product.stock);
}

export async function lockProductBalance(tx: Prisma.TransactionClient, id: string) {
  const [balance] = await tx.$queryRaw<PhysicalBalance[]>`
    SELECT "physicalStock", "reservedStock" FROM "CatalogProduct" WHERE id = ${id} FOR UPDATE
  `;
  return balance;
}

export async function changeReservedStock(
  tx: Prisma.TransactionClient, parts: { id: string; name: string; quantity: number }[], reserve: boolean,
) {
  for (const part of parts) {
    const balance = await lockProductBalance(tx, part.id);
    const available = reserve ? balance && physicalAvailable(balance) : balance?.reservedStock;
    if ((available ?? 0) < part.quantity) {
      throw new StoreError(reserve ? "Saldo disponível insuficiente para reservar " + part.name + "."
        : "Confira a reserva de " + part.name + " antes de cancelar.");
    }
    const changed = await tx.catalogProduct.updateMany({
      where: { id: part.id, ...(reserve ? { archivedAt: null, isKit: false } : {}) },
      data: { reservedStock: { increment: reserve ? part.quantity : -part.quantity } },
    });
    if (!changed.count) throw new StoreError(part.name + " deixou de estar disponível para reserva.");
  }
}

type Count = { id: string; expected: number | null; quantity: number };

export async function savePhysicalCounts(counts: Count[], note: string, operator: string) {
  await prisma.$transaction(async tx => {
    for (const count of [...counts].sort((a, b) => a.id.localeCompare(b.id))) {
      if (count.expected === count.quantity) continue;
      const product = await tx.catalogProduct.updateMany({
        where: { id: count.id, archivedAt: null, isKit: false, physicalStock: count.expected, reservedStock: { lte: count.quantity } },
        data: { physicalStock: count.quantity },
      });
      if (!product.count) {
        const current = await tx.catalogProduct.findUnique({ where: { id: count.id }, select: { name: true, reservedStock: true } });
        if (current && current.reservedStock > count.quantity) {
          throw new StoreError(current.name + " tem " + current.reservedStock + " unidades reservadas. Confira os pedidos de venda antes de reduzir o saldo.");
        }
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
  useReservation = false,
) {
  const sale = operation.kind === "COUNTER_SALE";
  for (const part of parts) {
    if (sale) {
      const balance = await lockProductBalance(tx, part.id);
      const available = useReservation ? balance?.reservedStock : balance && physicalAvailable(balance);
      if ((available ?? 0) < part.quantity) throw new StoreError("Saldo disponível insuficiente para " + part.name + ".");
    }
    const difference = sale ? -part.quantity : part.quantity;
    const [updated] = await tx.catalogProduct.updateManyAndReturn({
      where: {
        id: part.id, isKit: false,
        ...(sale ? { ...(useReservation ? {} : { archivedAt: null }), physicalStock: { gte: part.quantity } }
          : { physicalStock: { not: null, lte: 2_147_483_647 - part.quantity } }),
      },
      data: { physicalStock: { increment: difference }, ...(useReservation ? { reservedStock: { decrement: part.quantity } } : {}) },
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
