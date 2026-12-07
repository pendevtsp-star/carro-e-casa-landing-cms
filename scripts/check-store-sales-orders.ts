import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { confirmCatalogOrder } from "../src/lib/catalog-orders";
import { prisma } from "../src/lib/prisma";
import { itemSalesFilters, storeItemSales } from "../src/lib/store-item-sales";
import { closeStoreCash, openStoreCash, recordCounterSale } from "../src/lib/store-operations";
import { cancelStoreQuote, quoteNumber, reserveStoreQuote, saveStoreQuote } from "../src/lib/store-quotes";
import { onlineAvailable, savePhysicalCounts } from "../src/lib/store-stock";

async function main() {
  const database = new URL(process.env.DATABASE_URL ?? "");
  assert.equal(database.hostname, "127.0.0.1");
  assert.equal(database.pathname, "/carro_gestao_test");
  const tag = randomUUID().slice(0, 12);
  const operator = "Operador " + tag;
  const category = await prisma.catalogCategory.upsert({
    where: { key: "teste-gestao" }, update: {}, create: { key: "teste-gestao", name: "Teste de gestão" },
  });
  const product = await prisma.catalogProduct.create({ data: {
    name: "Peça " + tag, code: "PECA-" + tag, slug: "peca-" + tag, price: 5000, stock: 3, physicalStock: 3,
    category: category.name, active: true, summary: "", description: "", imageUrl: "",
  } });
  const kit = await prisma.catalogProduct.create({ data: {
    name: "Combo " + tag, code: "COMBO-" + tag, slug: "combo-" + tag, price: 7500,
    category: category.name, isKit: true, summary: "", description: "", imageUrl: "",
    components: { create: { productId: product.id, quantity: 2 } },
  } });
  const balance = () => prisma.catalogProduct.findUniqueOrThrow({ where: { id: product.id } });
  const piece = (quantity: number) => ({ id: product.id, quantity, expectedPrice: product.price });
  const details = { customer: "Cliente " + tag, phone: null, validUntil: null, paymentNote: null, notes: null, discount: 0, deliveryFee: 0 };
  const input = { ...details, requestId: randomUUID(), reserve: true, items: [{ id: kit.id, quantity: 1, expectedPrice: kit.price }] };
  await assert.rejects(saveStoreQuote({ ...input, items: [...input.items, piece(2)] }, operator), /insuficiente/);
  const attempts = await Promise.allSettled([saveStoreQuote(input, operator), saveStoreQuote({ ...input, requestId: randomUUID() }, operator)]);
  const accepted = attempts.filter(result => result.status === "fulfilled");
  assert.equal(accepted.length, 1);
  const order = accepted[0].value;
  const replay = await saveStoreQuote({ ...input, requestId: order.requestId }, operator);
  assert.equal(replay.id, order.id);
  assert.equal((await balance()).physicalStock, 3);
  assert.equal((await balance()).reservedStock, 2);
  assert.equal(onlineAvailable(await balance()), 1);
  await assert.rejects(savePhysicalCounts([{ id: product.id, expected: 3, quantity: 1 }], "Teste", operator), /reservadas/);

  const online = await prisma.catalogOrder.create({ data: {
    requestId: randomUUID(), code: "ONLINE-" + tag, quoteKey: tag, payment: "PIX", fulfillment: "PICKUP", leadTime: "Hoje",
    subtotal: 10000, promotion: 0, discount: 0, fee: 0, total: 10000,
    lines: { create: { productId: product.id, code: product.code, name: product.name, quantity: 2, unitPrice: product.price,
      promotion: 0, discount: 0, components: [{ id: product.id, name: product.name, quantity: 1 }] } },
  } });
  await assert.rejects(confirmCatalogOrder(online.id, null, undefined, operator), /Saldo insuficiente/);
  const session = await openStoreCash(0, operator);
  try {
    const sale = { sessionId: session.id, requestId: randomUUID(), payment: "PIX" as const, installments: null, cashReceived: null, discount: 0 };
    await assert.rejects(recordCounterSale({ ...sale, items: [piece(2)] }, operator), /insuficiente/);
    assert.equal(await cancelStoreQuote(order.id, order.updatedAt.toISOString()), true);
    assert.equal(onlineAvailable(await balance()), 3);
    const quote = await saveStoreQuote({ ...details, requestId: randomUUID(), items: [piece(2)] }, operator);
    assert.equal((await balance()).reservedStock, 0);
    const converted = await reserveStoreQuote(quote.id, quote.updatedAt.toISOString());
    assert.equal((await balance()).reservedStock, 2);
    const payment = { ...sale, quoteId: quote.id, quoteVersion: converted.updatedAt.toISOString(), items: [] };
    const recorded = await recordCounterSale(payment, operator);
    assert.equal((await recordCounterSale(payment, operator)).id, recorded.id);
    await assert.rejects(cancelStoreQuote(converted.id, converted.updatedAt.toISOString()), /mudou/);
    assert.equal((await balance()).physicalStock, 1);
    assert.equal((await balance()).reservedStock, 0);

    const filters = itemSalesFilters({ produto: product.code, cliente: details.customer, operador: operator, canal: "interno" });
    const lines = await storeItemSales(filters, 1);
    assert.equal(lines.length, 1);
    assert.equal(lines[0].reference, quoteNumber(converted.number, converted.reservedAt));
    assert.equal(lines[0].amount, 10000);
    assert.equal(lines[0].status, "concluida");
    assert.deepEqual(lines, await storeItemSales(filters));
    assert.equal((await storeItemSales(itemSalesFilters({ produto: kit.code, situacao: "cancelada" }))).length, 1);
    assert.equal((await storeItemSales(itemSalesFilters({ codigo: online.code, canal: "online" }))).length, 1);
    console.log("Reserva concorrente, saldo compartilhado, cancelamento, venda, filtros e exportação por item validados.");
  } finally {
    await closeStoreCash(session.id, 0, operator);
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
