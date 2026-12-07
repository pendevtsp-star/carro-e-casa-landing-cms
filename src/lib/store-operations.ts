import { Prisma } from "@/generated/prisma/client";
import { catalogSettings } from "@/lib/catalog-data";
import { availableCreditInstallments, maxOrderCents, normalizeRegion, stockRequirements } from "@/lib/catalog";
import { prisma } from "@/lib/prisma";
import { saleNumber, storePayments, type StorePaymentOption } from "@/lib/store-labels";
import { lockQuote, productComponents, quoteExpired, savedComponents } from "@/lib/store-quotes";
import { moveCounterStock, physicalAvailable, StoreError } from "@/lib/store-stock";

const counterProductSelect = {
  id: true, code: true, barcode: true, name: true, price: true, physicalStock: true, reservedStock: true, inventoryUnit: true, isKit: true,
  components: { select: { quantity: true, product: { select: {
    id: true, name: true, physicalStock: true, reservedStock: true, archivedAt: true,
  } } } },
} satisfies Prisma.CatalogProductSelect;

type CounterProduct = Prisma.CatalogProductGetPayload<{ select: typeof counterProductSelect }>;

function counterAvailable(product: CounterProduct) {
  if (!product.isKit) return physicalAvailable(product);
  return product.components.reduce((available, part) => Math.min(available,
    part.product.archivedAt ? 0 : Math.floor((physicalAvailable(part.product) ?? 0) / part.quantity)),
  product.components.length ? Infinity : 0);
}

export async function findCounterProducts(term: string) {
  const exact = await prisma.catalogProduct.findMany({
    where: { archivedAt: null, OR: [{ code: { equals: term, mode: "insensitive" } }, { barcode: term }, { hiperCode: term }] },
    select: counterProductSelect,
  });
  let products = exact;
  if (!exact.length) {
    const normalized = normalizeRegion(term);
    const words = normalized.split(" ").filter(Boolean).slice(0, 12);
    if (!words.length) return { exact: false, products: [] };
    const name = Prisma.sql`translate(lower(name), 'áàãâäéèêëíìîïóòõôöúùûüç', 'aaaaaeeeeiiiiooooouuuuc')`;
    const matches = words.map(word => Prisma.sql`(strpos(${name}, ${word}) > 0 OR strpos(lower(code), ${word}) > 0 OR strpos(barcode, ${word}) = 1)`);
    const rows = await prisma.$queryRaw<{ id: string }[]>`
      SELECT id FROM "CatalogProduct"
      WHERE "archivedAt" IS NULL AND ${Prisma.join(matches, " AND ")}
      ORDER BY CASE WHEN strpos(lower(code), ${normalized}) = 1 THEN 0
        WHEN strpos(${name}, ${normalized}) = 1 THEN 1 ELSE 2 END, name, id LIMIT 15
    `;
    const ids = rows.map(row => row.id);
    const matchesById = new Map((await prisma.catalogProduct.findMany({
      where: { id: { in: ids }, archivedAt: null }, select: counterProductSelect,
    })).map(product => [product.id, product]));
    products = ids.flatMap(id => matchesById.get(id) ?? []);
  }
  return { exact: exact.length === 1, products: products.map(product => ({
    id: product.id, code: product.code, barcode: product.barcode, name: product.name, price: product.price,
    unit: product.inventoryUnit, available: counterAvailable(product), isKit: product.isKit,
  })) };
}

async function lockOpenCash(tx: Prisma.TransactionClient, id: string) {
  const rows = await tx.$queryRaw<{ openingCash: number }[]>`
    SELECT "openingCash" FROM "StoreCashSession"
    WHERE "id" = ${id} AND "closedAt" IS NULL FOR UPDATE
  `;
  if (!rows.length) throw new StoreError("Este caixa já foi fechado. Abra um caixa para continuar.");
  return rows[0];
}

export async function openStoreCash(amount: number, operator: string) {
  try {
    return await prisma.storeCashSession.create({ data: { openingCash: amount, openedBy: operator } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new StoreError("Já existe um caixa aberto. Atualize a página para continuar.");
    }
    throw error;
  }
}

export async function cashSessionTotals(
  cashSessionId: string, openingCash: number, db: Prisma.TransactionClient = prisma,
) {
  const [sales, returns] = await Promise.all([
    db.storeSale.groupBy({ by: ["payment"], where: { cashSessionId }, _sum: { total: true }, _count: true }),
    db.storeSale.groupBy({ by: ["payment"], where: { returnSessionId: cashSessionId }, _sum: { total: true }, _count: true }),
  ]);
  const payments = storePayments.map(payment => ({
    payment,
    sales: sales.find(row => row.payment === payment)?._sum.total ?? 0,
    returns: returns.find(row => row.payment === payment)?._sum.total ?? 0,
  }));
  const cash = payments[0];
  return {
    payments, expectedCash: openingCash + cash.sales - cash.returns,
    salesCount: sales.reduce((sum, row) => sum + row._count, 0),
    returnsCount: returns.reduce((sum, row) => sum + row._count, 0),
  };
}

export async function closeStoreCash(id: string, countedCash: number, operator: string) {
  return prisma.$transaction(async tx => {
    const { openingCash } = await lockOpenCash(tx, id);
    const { expectedCash } = await cashSessionTotals(id, openingCash, tx);
    return tx.storeCashSession.update({
      where: { id }, data: { countedCash, expectedCash, closedBy: operator, closedAt: new Date() },
    });
  });
}

type CounterInput = {
  quoteId?: string;
  quoteVersion?: string;
  customerId?: string;
  sessionId: string;
  requestId: string;
  payment: StorePaymentOption;
  installments: number | null;
  discount: number;
  cashReceived: number | null;
  items: { id: string; quantity: number; expectedPrice: number }[];
};

export async function recordCounterSale(input: CounterInput, operator: string) {
  const existing = await prisma.storeSale.findUnique({ where: { requestId: input.requestId } });
  if (existing) return existing;
  const settings = input.installments ? await catalogSettings() : null;
  return prisma.$transaction(async tx => {
    await lockOpenCash(tx, input.sessionId);
    const saved = await tx.storeSale.findUnique({ where: { requestId: input.requestId } });
    if (saved) return saved;

    if (input.quoteId) await lockQuote(tx, input.quoteId);
    const quote = input.quoteId ? await tx.storeQuote.findUniqueOrThrow({
      where: { id: input.quoteId }, include: { lines: true, sale: { select: { id: true } } },
    }) : null;
    if (quote && (quote.sale || quote.canceledAt || (!quote.reservedAt && quoteExpired(quote.validUntil)) || quote.updatedAt.toISOString() !== input.quoteVersion)) {
      throw new StoreError(quote.reservedAt ? "O pedido mudou. Abra a versão atual para continuar."
        : "Confira o orçamento. Ele pode ter sido alterado, cancelado, vencido ou já convertido.");
    }
    const quotationLines = new Map(quote?.lines.map(line => [line.productId, line]));
    const items = quote ? quote.lines.map(line => ({ id: line.productId, quantity: line.quantity, expectedPrice: line.unitPrice })) : input.items;
    const products = quote?.reservedAt ? [] : await tx.catalogProduct.findMany({
      where: { id: { in: items.map(item => item.id) }, archivedAt: null }, select: counterProductSelect,
    });
    const lines = quote?.reservedAt ? quote.lines.map(line => ({
      productId: line.productId, code: line.code, name: line.name, quantity: line.quantity,
      unitPrice: line.unitPrice, components: savedComponents.parse(line.components),
    })) : items.map(item => {
      const product = products.find(product => product.id === item.id);
      if (!product) throw new StoreError("Um item foi retirado. Confira os produtos da venda.");
      if (!quote && item.expectedPrice !== product.price) throw new StoreError("O preço mudou para " + product.name + ". Adicione o item novamente.");
      if ((counterAvailable(product) ?? 0) < item.quantity) throw new StoreError("Saldo físico insuficiente para " + product.name + ".");
      const components = productComponents(product);
      const snapshot = quotationLines.get(product.id);
      if (snapshot && product.isKit) {
        const previous = savedComponents.parse(snapshot.components);
        if (previous.length !== components.length || previous.some((part, index) =>
          part.id !== components[index].id || part.quantity !== components[index].quantity)) {
          throw new StoreError("A composição de " + product.name + " mudou. Revise o orçamento.");
        }
      }
      return {
        productId: product.id, code: snapshot?.code ?? product.code, name: snapshot?.name ?? product.name,
        quantity: item.quantity, unitPrice: item.expectedPrice, components,
      };
    });
    const subtotal = lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);
    const discount = quote?.discount ?? input.discount;
    const deliveryFee = quote?.deliveryFee ?? 0;
    const total = subtotal - discount + deliveryFee;
    if (total <= 0 || discount > subtotal || subtotal > maxOrderCents || total > maxOrderCents) throw new StoreError("Confira o desconto e o total da venda.");
    if (input.payment === "CASH" && (input.cashReceived ?? 0) < total) {
      throw new StoreError("O valor recebido em dinheiro está abaixo do total da venda.");
    }
    if (input.installments && (!settings || input.payment !== "CREDIT" || input.installments > availableCreditInstallments(total, settings))) {
      throw new StoreError("Confira o número de parcelas disponível para esta venda.");
    }
    const customerId = quote?.reservedAt ? undefined : input.customerId;
    const customer = customerId ? await tx.storeCustomer.findUnique({
      where: { id: customerId, active: true }, select: { id: true, name: true },
    }) : null;
    if (customerId && !customer) throw new StoreError("Selecione novamente o cliente da venda.");
    const sale = await tx.storeSale.create({
      data: {
        customerId: customer?.id, customerName: customer?.name ?? quote?.customer,
        cashSessionId: input.sessionId, requestId: input.requestId, soldBy: operator, payment: input.payment,
        subtotal, discount, deliveryFee, total, quoteId: quote?.id, cashReceived: input.payment === "CASH" ? input.cashReceived : null,
        installments: input.installments, lines: { create: lines },
      },
    });
    await moveCounterStock(tx, stockRequirements(lines), {
      kind: "COUNTER_SALE", reference: saleNumber(sale.number), operator,
    }, Boolean(quote?.reservedAt));
    return sale;
  });
}

export async function returnCounterSale(id: string, sessionId: string, reason: string, operator: string) {
  return prisma.$transaction(async tx => {
    await lockOpenCash(tx, sessionId);
    const sale = await tx.storeSale.findUnique({ where: { id }, include: { lines: true } });
    if (!sale) throw new StoreError("Venda não encontrada.");
    const changed = await tx.storeSale.updateMany({
      where: { id, returnedAt: null },
      data: { returnedAt: new Date(), returnedBy: operator, returnSessionId: sessionId, returnReason: reason },
    });
    if (!changed.count) throw new StoreError("A devolução desta venda já foi registrada.");
    const lines = sale.lines.map(line => ({ quantity: line.quantity, components: savedComponents.parse(line.components) }));
    await moveCounterStock(tx, stockRequirements(lines), {
      kind: "COUNTER_RETURN", reference: saleNumber(sale.number), operator, note: reason,
    });
  });
}
