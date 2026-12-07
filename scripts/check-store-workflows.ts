import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { toBuffer } from "@bwip-js/node";
import { can, canAccessAdminPath } from "../src/lib/admin-permissions";
import { prisma } from "../src/lib/prisma";
import { closeStoreCash, openStoreCash, recordCounterSale, returnCounterSale } from "../src/lib/store-operations";
import { parseLabelBatch } from "../src/lib/store-label-batch";
import { calculatePricing, parsePricingPercentage, reviewPricing } from "../src/lib/store-pricing";
import { cancelStoreQuote, quoteExpired, saveStoreQuote } from "../src/lib/store-quotes";

async function main() {
  const database = new URL(process.env.DATABASE_URL ?? "");
  assert.equal(database.hostname, "127.0.0.1");
  assert.equal(database.pathname, "/carro_gestao_test");

  assert.equal(canAccessAdminPath("seller", "/admin/operacao/orcamentos/novo"), true);
  assert.equal(canAccessAdminPath("seller", "/admin/operacao/caixa"), false);
  assert.equal(canAccessAdminPath("cashier", "/admin/operacao/caixa"), true);
  assert.equal(canAccessAdminPath("stock", "/admin/operacao/estoque/exportar"), true);
  assert.equal(canAccessAdminPath("stock", "/admin/operacao/balcao"), false);
  assert.equal(can("seller", "manageUsers"), false);
  assert.equal(can("unknown", "manageUsers"), false);
  assert.equal(can("owner", "manageUsers"), true);
  const combined = { role: "stock", extraRoles: ["cashier", "owner"] };
  assert.equal(canAccessAdminPath(combined, "/admin/operacao/estoque"), true);
  assert.equal(canAccessAdminPath(combined, "/admin/operacao/caixa"), true);
  assert.equal(can(combined, "manageUsers"), false);
  assert.equal(can({ role: "unknown", extraRoles: ["cashier"] }, "manageCash"), false);

  const pricing = { purchaseCost: 13_000, purchaseFees: 0, overhead: 1_500, taxes: 900, sellingFees: 300, profitMargin: 4_600 };
  const calculated = calculatePricing(pricing);
  assert.equal(calculated?.suggested, 48_149);
  assert.equal(calculated?.minimum, 17_809);
  assert.equal(reviewPricing(17_808, pricing).status, "abaixo-minimo");
  assert.equal(reviewPricing(48_148, pricing).status, "abaixo-meta");
  assert.equal(reviewPricing(48_149, pricing).status, "na-meta");
  assert.deepEqual(reviewPricing(48_149, null), { status: "sem-custo", margin: null });
  assert.deepEqual(parseLabelBatch({ itens: "abc,def,abc", copias: "2", papel: "termica" }), { ids: ["abc", "def"], copies: 2, paper: "termica" });
  assert.equal(parseLabelBatch({ itens: "abc", copias: "11" }), null);
  assert.equal(parseLabelBatch({ itens: "abc, invalid" }), null);
  assert.equal(parseLabelBatch({ itens: Array.from({ length: 25 }, (_, i) => "item" + i).join(","), copias: "10" }), null);
  assert.equal(calculatePricing({ ...pricing, profitMargin: 7300 }), null);
  assert.equal(parsePricingPercentage("12,34"), 1234);
  assert.ok(Number.isNaN(parsePricingPercentage("10.001")));
  assert.equal(quoteExpired(new Date("2026-12-08T00:00:00Z"), new Date("2026-12-08T10:00:00Z")), false);
  assert.equal(quoteExpired(new Date("2026-12-07T00:00:00Z"), new Date("2026-12-08T10:00:00Z")), true);
  const label = await toBuffer({ bcid: "code128", text: "TEST-0001", scale: 3, height: 12 });
  assert.equal(label.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");

  const ref = randomUUID().slice(0, 12);
  const category = await prisma.catalogCategory.upsert({
    where: { key: "teste-gestao" }, update: {}, create: { key: "teste-gestao", name: "Teste de gestão" },
  });
  const product = await prisma.catalogProduct.create({ data: {
    name: "Kit comercial de teste", code: "ORC-" + ref, slug: "orc-" + ref, active: true,
    category: category.name, summary: "", description: "", imageUrl: "", price: 5000, stock: 3, physicalStock: 3,
  } });
  const operator = "Teste de orçamento";
  const input = {
    requestId: randomUUID(), customer: null, phone: "82999990000", validUntil: null, paymentNote: "Pix",
    notes: "Retirada combinada", discount: 200, deliveryFee: 700, items: [{ id: product.id, quantity: 2, expectedPrice: 5000 }],
  };
  const quote = await saveStoreQuote(input, operator);
  assert.equal((await saveStoreQuote(input, operator)).id, quote.id);
  assert.equal(quote.total, 10_500);
  assert.equal((await prisma.catalogProduct.findUniqueOrThrow({ where: { id: product.id } })).physicalStock, 3);
  await prisma.catalogProduct.update({ where: { id: product.id }, data: { price: 7300 } });
  const cashier = await openStoreCash(0, operator);
  try {
    const saleInput = {
      sessionId: cashier.id, requestId: randomUUID(), quoteId: quote.id, quoteVersion: quote.updatedAt.toISOString(),
      payment: "PIX" as const, installments: null, discount: 0, cashReceived: null, items: [],
    };
    const attempts = await Promise.allSettled([
      recordCounterSale(saleInput, operator),
      recordCounterSale({ ...saleInput, requestId: randomUUID() }, operator),
    ]);
    const saved = attempts.filter(attempt => attempt.status === "fulfilled");
    assert.equal(saved.length, 1);
    assert.equal(saved[0].value.total, 10_500);
    assert.equal(saved[0].value.deliveryFee, 700);
    assert.equal((await prisma.catalogProduct.findUniqueOrThrow({ where: { id: product.id } })).physicalStock, 1);
    await assert.rejects(cancelStoreQuote(quote.id, quote.updatedAt.toISOString()), /mudou/);
    await returnCounterSale(saved[0].value.id, cashier.id, "Estorno de teste", operator);
    assert.equal((await prisma.catalogProduct.findUniqueOrThrow({ where: { id: product.id } })).physicalStock, 3);
    const canceled = await saveStoreQuote({ ...input, requestId: randomUUID(), items: [{ id: product.id, quantity: 1, expectedPrice: 7300 }] }, operator);
    await cancelStoreQuote(canceled.id, canceled.updatedAt.toISOString());
    await assert.rejects(recordCounterSale({
      ...saleInput, requestId: randomUUID(), quoteId: canceled.id, quoteVersion: canceled.updatedAt.toISOString(),
    }, operator), /cancelado/);
  } finally {
    await closeStoreCash(cashier.id, 0, operator);
  }

  console.log("Permissões, markup, etiqueta, orçamento sem reserva e conversão única verificados.");
}

main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
