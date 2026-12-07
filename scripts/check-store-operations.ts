import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { cancelCatalogOrder, confirmCatalogOrder, quoteCatalog, submitCatalogOrder } from "../src/lib/catalog-orders";
import { prisma } from "../src/lib/prisma";
import { readInventoryFile } from "../src/lib/store-inventory-file";
import { cashSessionTotals, closeStoreCash, openStoreCash, recordCounterSale, returnCounterSale } from "../src/lib/store-operations";
import { savePhysicalCounts } from "../src/lib/store-stock";

async function main() {
  const database = new URL(process.env.DATABASE_URL ?? "");
  assert.equal(database.hostname, "127.0.0.1");
  assert.equal(database.pathname, "/carro_gestao_test");

  const tag = randomUUID().slice(0, 12);
  const operator = "Teste do balcão";
  const category = await prisma.catalogCategory.upsert({
    where: { key: "teste-gestao" }, update: {}, create: { key: "teste-gestao", name: "Teste de gestão" },
  });
  const product = await prisma.catalogProduct.create({
    data: {
      name: "Última unidade " + tag, code: "TEST-" + tag, slug: "teste-caixa-" + tag,
      category: category.name, stock: 1, active: true, price: 2500, summary: "", description: "", imageUrl: "",
    },
  });
  await savePhysicalCounts([{ id: product.id, expected: null, quantity: 1 }], "Contagem de teste", operator);
  await assert.rejects(savePhysicalCounts([{ id: product.id, expected: null, quantity: 2 }], "Contagem antiga", operator), /estoque mudou/);
  const opening = await Promise.allSettled([openStoreCash(5000, operator), openStoreCash(5000, operator)]);
  assert.equal(opening.filter(result => result.status === "fulfilled").length, 1);
  const session = opening.find(result => result.status === "fulfilled");
  assert.ok(session);
  const cashId = session.value.id;

  await prisma.catalogSetting.upsert({
    where: { id: "main" }, create: { enabled: true, pixEnabled: true, pickupLeadTime: "A combinar" },
    update: { enabled: true, pixEnabled: true, pickupLeadTime: "A combinar" },
  });
  const checkout = {
    items: [{ id: product.id, quantity: 1 }], payment: "PIX", fulfillment: "PICKUP", region: null,
  };
  const { quote } = await quoteCatalog(checkout);
  const placed = await submitCatalogOrder({ ...checkout, requestId: randomUUID(), acceptedKey: quote.key });
  assert.ok(placed.code);
  const order = await prisma.catalogOrder.findUniqueOrThrow({ where: { code: placed.code } });
  const counter = {
    sessionId: cashId, requestId: randomUUID(), payment: "CASH" as const, installments: null,
    discount: 0, cashReceived: 3000, items: [{ id: product.id, quantity: 1, expectedPrice: 2500 }],
  };
  const race = await Promise.allSettled([
    recordCounterSale(counter, operator),
    confirmCatalogOrder(order.id, null, undefined, operator),
  ]);
  assert.equal(race.filter(result => result.status === "fulfilled").length, 1);
  assert.equal((await prisma.catalogProduct.findUniqueOrThrow({ where: { id: product.id } })).physicalStock, 0);
  await assert.rejects(quoteCatalog(checkout), /indisponível/);

  let sale;
  if (race[0].status === "fulfilled") {
    sale = race[0].value;
    await assert.rejects(confirmCatalogOrder(order.id, null, undefined, operator), /Saldo insuficiente/);
  } else {
    assert.equal((await prisma.catalogOrder.findUniqueOrThrow({ where: { id: order.id } })).status, "CONFIRMED");
    await cancelCatalogOrder(order.id, true, operator);
    assert.equal((await prisma.catalogProduct.findUniqueOrThrow({ where: { id: product.id } })).physicalStock, 1);
    sale = await recordCounterSale(counter, operator);
  }
  assert.equal((await recordCounterSale(counter, operator)).id, sale.id);
  assert.equal((await cashSessionTotals(cashId, 5000)).expectedCash, 7500);
  await returnCounterSale(sale.id, cashId, "Devolução de teste", operator);
  await assert.rejects(returnCounterSale(sale.id, cashId, "Tentativa duplicada", operator), /já foi registrada/);
  assert.equal((await prisma.catalogProduct.findUniqueOrThrow({ where: { id: product.id } })).physicalStock, 1);

  const onlineQuote = await quoteCatalog(checkout);
  const onlinePlaced = await submitCatalogOrder({ ...checkout, requestId: randomUUID(), acceptedKey: onlineQuote.quote.key });
  const onlineOrder = await prisma.catalogOrder.findUniqueOrThrow({ where: { code: onlinePlaced.code } });
  await confirmCatalogOrder(onlineOrder.id, null, undefined, operator);
  assert.equal((await prisma.catalogProduct.findUniqueOrThrow({ where: { id: product.id } })).physicalStock, 0);
  await cancelCatalogOrder(onlineOrder.id, true, operator);
  await cancelCatalogOrder(onlineOrder.id, true, operator);
  assert.deepEqual((await prisma.storeStockMovement.findMany({
    where: { onlineOrderId: onlineOrder.id }, select: { kind: true, difference: true, balance: true }, orderBy: { createdAt: "asc" },
  })), [
    { kind: "ONLINE_SALE", difference: -1, balance: 0 },
    { kind: "ONLINE_RETURN", difference: 1, balance: 1 },
  ]);

  // An older online order moves the online allocation only, even after the item is counted.
  const legacy = await prisma.catalogProduct.create({
    data: {
      name: "Produto anterior", code: "ANT-" + tag, slug: "anterior-" + tag, category: category.name,
      stock: 2, active: true, price: 900, summary: "", description: "", imageUrl: "",
    },
  });
  const legacyCheckout = { ...checkout, items: [{ id: legacy.id, quantity: 1 }] };
  const legacyQuote = await quoteCatalog(legacyCheckout);
  const legacyPlaced = await submitCatalogOrder({ ...legacyCheckout, requestId: randomUUID(), acceptedKey: legacyQuote.quote.key });
  const legacyOrder = await prisma.catalogOrder.findUniqueOrThrow({ where: { code: legacyPlaced.code } });
  await confirmCatalogOrder(legacyOrder.id, null);
  await savePhysicalCounts([{ id: legacy.id, expected: null, quantity: 1 }], "Primeira contagem", operator);
  await cancelCatalogOrder(legacyOrder.id, true, operator);
  const afterCancel = await prisma.catalogProduct.findUniqueOrThrow({ where: { id: legacy.id } });
  assert.equal(afterCancel.physicalStock, 1);
  assert.equal(afterCancel.stock, 2);

  const closed = await closeStoreCash(cashId, 4900, operator);
  assert.equal(closed.expectedCash, 5000);
  assert.equal(closed.countedCash, 4900);
  assert.equal((await cashSessionTotals(cashId, 5000)).returnsCount, 1);
  await assert.rejects(recordCounterSale({ ...counter, requestId: randomUUID() }, operator), /fechado/);

  assert.deepEqual(readInventoryFile('Código;Produto;Quantidade\nTESTE;"Luva; azul";1,000\n')[0], {
    identifiers: ["TESTE"], label: "Luva; azul", line: 2, quantity: 1,
  });
  if (process.argv[2]) {
    const raw = readFileSync(process.argv[2]);
    let content;
    try {
      content = new TextDecoder("utf-8", { fatal: true }).decode(raw);
    } catch {
      content = new TextDecoder("windows-1252").decode(raw);
    }
    const rows = readInventoryFile(content);
    assert.ok(rows.length > 1 && rows.every(row => row.quantity !== null && row.identifiers[0].startsWith("INV-")));
    console.log("Inventário enviado: " + rows.length + " linhas lidas.");
  }
  console.log("Conferência, venda, pedido online, saldo concorrente, devolução e fechamento verificados.");
}

main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
