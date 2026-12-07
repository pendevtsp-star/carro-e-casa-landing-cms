import type { Prisma } from "@/generated/prisma/client";
import { maxOrderCents } from "@/lib/catalog";
import { prisma } from "@/lib/prisma";
import { validateCarrier } from "@/lib/store-carriers";
import { StoreError } from "@/lib/store-stock";

export const purchaseNumber = (number: number) => "PC-" + String(number).padStart(6, "0");

export const purchaseStates = {
  DRAFT: "Rascunho", ORDERED: "Aguardando entrega", RECEIVED: "Recebido", CLOSED: "Encerrado com diferença", CANCELED: "Cancelado",
} as const;

async function lockPurchase(tx: Prisma.TransactionClient, id: string) {
  await tx.$queryRaw`SELECT id FROM "StorePurchase" WHERE id = ${id} FOR UPDATE`;
  const purchase = await tx.storePurchase.findUnique({
    where: { id }, include: { lines: true, supplier: { select: { taxId: true, active: true } } },
  });
  if (!purchase) throw new StoreError("Pedido de compra não encontrado.");
  return purchase;
}

export async function savePurchase(input: {
  id?: string; version?: string; requestId: string; supplierId: string; carrierId?: string | null; expectedOn: Date | null; notes: string | null;
  lines: { productId: string; quantity: number; unitCost: number }[];
}, operator: string) {
  const values = new Map(input.lines.map(line => [line.productId, line]));
  const total = input.lines.reduce((sum, line) => sum + line.quantity * line.unitCost, 0);
  if (!values.size || values.size !== input.lines.length || total <= 0 || total > maxOrderCents) {
    throw new StoreError("Confira os itens, as quantidades e o valor total do pedido.");
  }
  return prisma.$transaction(async tx => {
    const old = input.id ? await lockPurchase(tx, input.id) : null;
    if (old && (old.status !== "DRAFT" || old.updatedAt.toISOString() !== input.version)) {
      throw new StoreError("O pedido mudou. Atualize a página antes de editar.");
    }
    const supplier = await tx.storeSupplier.findUnique({ where: { id: input.supplierId }, select: { active: true } });
    if (!supplier?.active) throw new StoreError("Selecione um fornecedor ativo.");
    if (input.carrierId !== undefined) await validateCarrier(tx, input.carrierId, old?.carrierId);
    const products = await tx.catalogProduct.findMany({
      where: { id: { in: [...values.keys()] }, archivedAt: null, isKit: false }, select: { id: true, code: true, name: true },
    });
    if (products.length !== values.size) throw new StoreError("Um ou mais produtos estão indisponíveis para compra.");
    const byId = new Map(products.map(product => [product.id, product]));
    const lines = input.lines.map(value => ({ ...value, name: byId.get(value.productId)!.name, code: byId.get(value.productId)!.code }));
    const data = { supplierId: input.supplierId, carrierId: input.carrierId, expectedOn: input.expectedOn, notes: input.notes, total };
    if (old) return tx.storePurchase.update({ where: { id: old.id }, data: { ...data, lines: { deleteMany: {}, create: lines } } });
    const inserted = await tx.storePurchase.createMany({ data: { ...data, requestId: input.requestId, createdBy: operator }, skipDuplicates: true });
    const purchase = await tx.storePurchase.findUniqueOrThrow({ where: { requestId: input.requestId } });
    if (inserted.count) await tx.storePurchaseLine.createMany({ data: lines.map(line => ({ ...line, purchaseId: purchase.id })) });
    return purchase;
  });
}

export async function changePurchase(id: string, next: "ORDERED" | "CLOSED" | "CANCELED", version: string, reason?: string) {
  return prisma.$transaction(async tx => {
    const purchase = await lockPurchase(tx, id);
    if (purchase.updatedAt.toISOString() !== version) throw new StoreError("O pedido mudou. Atualize a página para continuar.");
    const received = purchase.lines.some(line => line.received > 0);
    if (next === "ORDERED" && purchase.status === "DRAFT" && purchase.supplier.active) {
      return tx.storePurchase.update({ where: { id }, data: { status: next, orderedAt: new Date() } });
    }
    if (next === "CANCELED" && (purchase.status === "DRAFT" || purchase.status === "ORDERED") && !received && reason
      || next === "CLOSED" && purchase.status === "ORDERED" && received && reason) {
      return tx.storePurchase.update({ where: { id }, data: { status: next, endedAt: new Date(), endReason: reason } });
    }
    throw new StoreError("A situação atual do pedido não permite esta ação.");
  });
}

export async function assignPurchaseCarrier(id: string, requested: string | null, version: string) {
  return prisma.$transaction(async tx => {
    const purchase = await lockPurchase(tx, id);
    if (purchase.status !== "DRAFT" && purchase.status !== "ORDERED") throw new StoreError("O pedido de compra já foi encerrado.");
    if (purchase.carrierId === requested) return;
    if (purchase.updatedAt.toISOString() !== version) throw new StoreError("O pedido de compra mudou. Atualize a página.");
    await validateCarrier(tx, requested, purchase.carrierId);
    await tx.storePurchase.update({ where: { id }, data: { carrierId: requested } });
  });
}

export async function receivePurchaseLines(
  tx: Prisma.TransactionClient, id: string, supplierTaxId: string | null, quantities: ReadonlyMap<string, { quantity: number }>,
) {
  const purchase = await lockPurchase(tx, id);
  if (purchase.status !== "ORDERED") throw new StoreError("O pedido não está aguardando mercadoria.");
  if (purchase.supplier.taxId && purchase.supplier.taxId !== supplierTaxId) {
    throw new StoreError("O documento do fornecedor na nota não corresponde ao pedido.");
  }
  const pending = new Map(purchase.lines.map(line => [line.productId, line]));
  for (const [productId, { quantity }] of quantities) {
    const line = pending.get(productId);
    if (!line || quantity > line.quantity - line.received) throw new StoreError("A nota tem produto ou quantidade fora do pedido selecionado.");
    await tx.storePurchaseLine.update({ where: { id: line.id }, data: { received: { increment: quantity } } });
  }
  const complete = purchase.lines.every(line => line.received + (quantities.get(line.productId)?.quantity ?? 0) === line.quantity);
  await tx.storePurchase.update({ where: { id }, data: complete ? { status: "RECEIVED", endedAt: new Date() } : { updatedAt: new Date() } });
}
