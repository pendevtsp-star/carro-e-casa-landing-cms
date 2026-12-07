import { Prisma } from "@/generated/prisma/client";
import { maxOrderCents, stockRequirements, type Component } from "@/lib/catalog";
import { prisma } from "@/lib/prisma";
import { changeReservedStock, StoreError } from "@/lib/store-stock";
import { z } from "zod";

export const orderPath = "/admin/operacao/pedidos-venda";
export const savedComponents = z.array(z.object({ id: z.string(), name: z.string(), quantity: z.number().int().positive() }));

const businessDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Maceio", year: "numeric", month: "2-digit", day: "2-digit",
});

export function quoteDate(value: Date) {
  return value.toISOString().slice(0, 10);
}

export function quoteExpired(validUntil: Date | null, now = new Date()) {
  return validUntil !== null && quoteDate(validUntil) < businessDay.format(now);
}

export function quoteStatus(quote: { canceledAt: Date | null; sale: unknown; validUntil: Date | null; reservedAt?: Date | null }) {
  if (quote.sale) return quote.reservedAt ? "Concluído" : "Convertido";
  if (quote.canceledAt) return "Cancelado";
  if (quote.reservedAt) return "Reservado";
  if (quoteExpired(quote.validUntil)) return "Vencido";
  return "Em aberto";
}

export function quoteNumber(value: number, reservedAt?: Date | null) {
  return (reservedAt ? "PV-" : "O-") + value.toString().padStart(6, "0");
}

type ProductPart = { quantity: number; product: { id: string; name: string } };

export function productComponents(product: { id: string; name: string; isKit: boolean; components: ProductPart[] }): Component[] {
  if (!product.isKit) return [{ id: product.id, name: product.name, quantity: 1 }];
  return product.components.map(part => ({ id: part.product.id, name: part.product.name, quantity: part.quantity }))
    .sort((a, b) => a.id.localeCompare(b.id));
}

export async function lockQuote(tx: Prisma.TransactionClient, id: string) {
  const rows = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "StoreQuote" WHERE "id" = ${id} FOR UPDATE`;
  if (!rows.length) throw new StoreError("Orçamento não encontrado.");
}

type QuoteInput = {
  id?: string; expectedVersion?: string; requestId: string;
  reserve?: boolean;
  customer: string | null; phone: string | null; validUntil: Date | null; paymentNote: string | null; notes: string | null;
  discount: number; deliveryFee: number;
  items: { id: string; quantity: number; expectedPrice: number }[];
};

export async function saveStoreQuote(input: QuoteInput, operator: string) {
  if (!input.id) {
    const existing = await prisma.storeQuote.findUnique({ where: { requestId: input.requestId } });
    if (existing) return existing;
  }
  return prisma.$transaction(async tx => {
    if (input.id) await lockQuote(tx, input.id);
    const current = input.id ? await tx.storeQuote.findUniqueOrThrow({ where: { id: input.id }, include: { lines: true, sale: true } }) : null;
    if (current && (input.reserve || current.reservedAt || current.canceledAt || current.sale || current.updatedAt.toISOString() !== input.expectedVersion)) {
      throw new StoreError("O orçamento mudou. Abra a versão atual antes de editar.");
    }
    const products = await tx.catalogProduct.findMany({
      where: { id: { in: input.items.map(item => item.id) }, archivedAt: null },
      select: { id: true, name: true, code: true, price: true, isKit: true,
        components: { select: { quantity: true, product: { select: { id: true, name: true } } } } },
    });
    const lines = input.items.map(item => {
      const product = products.find(row => row.id === item.id);
      const previous = current?.lines.find(row => row.productId === item.id);
      if (!product) throw new StoreError("Um produto foi retirado. Confira os itens do orçamento.");
      if (item.expectedPrice !== product.price && item.expectedPrice !== previous?.unitPrice) {
        throw new StoreError("O preço mudou para " + product.name + ". Adicione o produto novamente.");
      }
      return {
        productId: product.id, code: product.code, name: product.name, unitPrice: item.expectedPrice,
        quantity: item.quantity, components: productComponents(product),
      };
    });
    const subtotal = lines.reduce((total, line) => total + line.unitPrice * line.quantity, 0);
    const total = subtotal - input.discount + input.deliveryFee;
    if (input.discount > subtotal || total <= 0 || total > maxOrderCents || subtotal > maxOrderCents) {
      throw new StoreError("Confira o desconto, o frete e o total do orçamento.");
    }
    const data = {
      customer: input.customer, phone: input.phone, validUntil: input.validUntil, paymentNote: input.paymentNote,
      notes: input.notes, subtotal, discount: input.discount, deliveryFee: input.deliveryFee, total,
    };
    if (current) return tx.storeQuote.update({
      where: { id: current.id }, data: { ...data, lines: { deleteMany: {}, create: lines } },
    });
    if (input.reserve) {
      if (!input.customer) throw new StoreError("Informe o nome do cliente para reservar o pedido.");
      await reserveLines(tx, lines);
    }
    return tx.storeQuote.create({
      data: { ...data, reservedAt: input.reserve ? new Date() : null, requestId: input.requestId, createdBy: operator, lines: { create: lines } },
    });
  }).catch(async error => {
    if (!input.id && error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const existing = await prisma.storeQuote.findUnique({ where: { requestId: input.requestId } });
      if (existing) return existing;
    }
    throw error;
  });
}

async function reserveLines(tx: Prisma.TransactionClient, lines: { quantity: number; components: Component[] }[]) {
  if (!lines.length || lines.some(line => !line.components.length)) {
    throw new StoreError("Confira os produtos e a composição dos combos antes de reservar.");
  }
  await changeReservedStock(tx, stockRequirements(lines), true);
}

export async function reserveStoreQuote(id: string, expectedVersion: string) {
  return prisma.$transaction(async tx => {
    await lockQuote(tx, id);
    const quote = await tx.storeQuote.findUniqueOrThrow({ where: { id }, include: { lines: true, sale: true } });
    if (quote.reservedAt && !quote.canceledAt && !quote.sale) return quote;
    if (quoteStatus(quote) !== "Em aberto" || quote.updatedAt.toISOString() !== expectedVersion) {
      throw new StoreError("O orçamento mudou. Abra a versão atual antes de reservar.");
    }
    if (!quote.customer) throw new StoreError("Informe o nome do cliente no orçamento antes de reservar.");
    const products = await tx.catalogProduct.findMany({
      where: { id: { in: quote.lines.map(line => line.productId) }, archivedAt: null },
      select: { id: true, name: true, isKit: true,
        components: { select: { quantity: true, product: { select: { id: true, name: true } } } } },
    });
    const lines = quote.lines.map(line => {
      const product = products.find(row => row.id === line.productId);
      const components = savedComponents.parse(line.components);
      const current = product ? productComponents(product) : [];
      if (!product || current.length !== components.length || components.some((part, index) =>
        part.id !== current[index].id || part.quantity !== current[index].quantity)) {
        throw new StoreError("Revise o orçamento. A disponibilidade ou composição de " + line.name + " mudou.");
      }
      return { quantity: line.quantity, components };
    });
    await reserveLines(tx, lines);
    return tx.storeQuote.update({ where: { id }, data: { reservedAt: new Date(), validUntil: null } });
  });
}

export async function cancelStoreQuote(id: string, expectedVersion: string) {
  return prisma.$transaction(async tx => {
    await lockQuote(tx, id);
    const quote = await tx.storeQuote.findUniqueOrThrow({ where: { id }, include: { lines: true } });
    const changed = await tx.storeQuote.updateMany({
      where: { id, updatedAt: new Date(expectedVersion), canceledAt: null, sale: null }, data: { canceledAt: new Date() },
    });
    if (!changed.count) throw new StoreError("O orçamento mudou. Reabra a versão atual para cancelar.");
    if (quote.reservedAt) {
      await changeReservedStock(tx, stockRequirements(quote.lines.map(line => ({
        quantity: line.quantity, components: savedComponents.parse(line.components),
      }))), false);
    }
    return Boolean(quote.reservedAt);
  });
}
