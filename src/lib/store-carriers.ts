import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { StoreError } from "@/lib/store-stock";

export const carriersPath = "/admin/operacao/transportadoras";

export function getActiveCarriers() {
  return prisma.storeCarrier.findMany({
    where: { active: true }, orderBy: [{ name: "asc" }, { id: "asc" }], select: { id: true, name: true, active: true },
  });
}

export type CarrierOption = Awaited<ReturnType<typeof getActiveCarriers>>[number];

export async function validateCarrier(tx: Prisma.TransactionClient, requested: string | null, previous?: string | null) {
  if (!requested || requested === previous) return;
  const [carrier] = await tx.$queryRaw<{ active: boolean }[]>`SELECT active FROM "StoreCarrier" WHERE id = ${requested} FOR SHARE`;
  if (!carrier?.active) throw new StoreError("Selecione uma transportadora ativa.");
}

export async function assignDeliveryCarrier(id: string, requested: string | null, expected: string | null) {
  return prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM "CatalogOrder" WHERE id = ${id} FOR UPDATE`;
    const order = await tx.catalogOrder.findUnique({
      where: { id }, select: { fulfillment: true, status: true, progress: true, carrierId: true },
    });
    if (!order || order.fulfillment !== "DELIVERY" || order.status === "CANCELED" || order.progress === "COMPLETED") {
      throw new StoreError("A transportadora pode ser definida nas entregas que ainda estão em andamento.");
    }
    if (requested === order.carrierId) return;
    if (order.carrierId !== expected) throw new StoreError("A transportadora mudou. Atualize o pedido antes de salvar.");
    await validateCarrier(tx, requested, order.carrierId);
    await tx.catalogOrder.update({ where: { id }, data: { carrierId: requested } });
  });
}
