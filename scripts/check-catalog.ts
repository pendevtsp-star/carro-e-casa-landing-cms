
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { prisma } from "../src/lib/prisma";
import { deliveryKey, formatPhone, installmentLabel, orderMessage, unitAmounts } from "../src/lib/catalog";
import { advanceCatalogOrder, cancelCatalogOrder, confirmCatalogOrder, quoteCatalog, recordCatalogPayment, submitCatalogOrder } from "../src/lib/catalog-orders";
import { monthlyCatalogSales } from "../src/lib/catalog-data";
import { promotionStatus, storeMonthStart } from "../src/lib/catalog-promotions";
import { parseCatalogDate, parseCents } from "../src/lib/catalog-admin-input";
import { can } from "../src/lib/admin-permissions";

async function main() {
  const database = new URL(process.env.DATABASE_URL ?? "");
  assert.equal(database.hostname, "127.0.0.1");
  assert.equal(database.pathname, "/catalog_preview");
  assert.equal(formatPhone("+55 (82) 99999-9999"), "(82) 99999-9999");
  assert.equal(formatPhone("8230287161"), "(82) 3028-7161");
  assert.equal(parseCents("R$ 1.249,90", "o valor"), 124990);
  assert.throws(() => parseCents("12.90", "o valor"));
  assert.equal(parseCatalogDate("2026-12-03T10:00")?.toISOString(), "2026-12-03T13:00:00.000Z");
  const monthStart = new Date("2026-12-01T03:00:00.000Z");
  assert.equal(storeMonthStart(monthStart).toISOString(), monthStart.toISOString());
  assert.equal(storeMonthStart(new Date(monthStart.getTime() - 1)).toISOString(), "2026-11-01T03:00:00.000Z");
  const offer = { promotionPrice: 1000, promotionStart: new Date("2026-12-02T00:00:00Z"), promotionEnd: new Date("2026-12-04T00:00:00Z") };
  assert.equal(promotionStatus(offer, monthStart), "scheduled");
  assert.equal(promotionStatus(offer, offer.promotionStart), "active");
  assert.equal(promotionStatus(offer, offer.promotionEnd), "ended");
  assert.equal(promotionStatus({ ...offer, promotionPrice: null }, monthStart), "none");
  assert.equal(can("catalog", "manageOrders"), true);
  assert.equal(can("catalog", "manageUsers"), false);
  assert.equal(can("editor", "manageCatalog"), false);
  assert.equal(unitAmounts({
    price: 100, promotionPrice: 51, pixDiscount: true, cardDiscount: false, stackDiscount: true,
    categoryPaymentRule: { pixRate: null, cardRate: null, paymentPromotionStack: null },
  }, {
    pixRate: 1000, cardRate: 0, pixEnabled: true, cardEnabled: false, installmentsEnabled: false, maxInstallments: 2,
    pixAllProducts: false, cardAllProducts: false, paymentPromotionStack: null,
  }, "PIX").discount, 5);

  const code = "TEST-" + randomUUID().slice(0, 8);
  const product = await prisma.catalogProduct.create({ data: {
    code, slug: code.toLowerCase(), name: "Componente de teste",
    summary: "Componente fictício para teste automatizado.", description: "Teste de estoque.",
    price: 3000, stock: 2, promotionPrice: 2500, pixDiscount: true, stackDiscount: true, active: true,
    imageUrl: "/generated/carousel-auto-care.png",
  } });
  const kit = await prisma.catalogProduct.create({ data: {
    code: code + "-KIT", slug: code.toLowerCase() + "-kit", name: "Kit de teste",
    summary: "Kit fictício para teste automatizado.", description: "Teste de composição.",
    price: 5000, active: true, isKit: true, imageUrl: product.imageUrl,
    components: { create: { productId: product.id, quantity: 2 } },
  } });
  const created: string[] = [];
  try {
    const zone = await prisma.catalogDeliveryZone.findFirstOrThrow({ where: { district: "Poço" } });
    const request = { items: [{ id: product.id, quantity: 2 }], payment: "PIX", fulfillment: "DELIVERY", region: zone };
    assert.equal(deliveryKey({ city: "MACEIO ", district: "poco", state: "AL" }), zone.key);
    assert.match(installmentLabel(9001, 2), /1× de R\$\s*45,01 \+ 1× de R\$\s*45,00/);
    const outside = await quoteCatalog({ ...request, region: { city: "Recife", district: "Boa Viagem", state: "PE" } });
    assert.equal(outside.quote.fee, null);
    assert.equal(outside.quote.leadTime, null);
    const retailKit = await prisma.catalogProduct.findUniqueOrThrow({ where: { code: "KITBRILHO" } });
    const pontaVerde = await prisma.catalogDeliveryZone.findFirstOrThrow({ where: { district: "Ponta Verde" } });
    const kitRequest = { ...request, items: [{ id: retailKit.id, quantity: 2 }], region: pontaVerde };
    const pixKit = await quoteCatalog(kitRequest);
    assert.equal(pixKit.quote.subtotal, 7800);
    assert.equal(pixKit.quote.discount, 390);
    assert.equal(pixKit.quote.total, 8610);
    const cardKit = await quoteCatalog({ ...kitRequest, payment: "CARD_INSTALLMENTS", installments: 2 });
    assert.equal(cardKit.quote.discount, 0);
    assert.equal(cardKit.quote.installments, 2);
    assert.equal(cardKit.quote.total, 9000);
    await assert.rejects(quoteCatalog({ ...kitRequest, payment: "CARD_INSTALLMENTS", installments: 7 }), /quantidade de parcelas/);
    const initial = await quoteCatalog(request);
    assert.equal(initial.quote.leadTime, "Até 1 dia útil após a confirmação");
    assert.equal(initial.quote.total, 5550);
    assert.match(orderMessage("CC-TEST", initial.quote, { name: "Ana", phone: "(82) 99999-9999" }), /Desconto Pix −R\$\s*2,50/);
    await prisma.catalogProduct.update({ where: { id: product.id }, data: { stackDiscount: false } });
    const changed = await submitCatalogOrder({ ...request, requestId: randomUUID(), acceptedKey: initial.quote.key });
    assert.equal(changed.code, undefined);
    assert.equal(changed.quote.total, 5800);
    await prisma.catalogProduct.update({ where: { id: product.id }, data: { promotionEnd: new Date(Date.now() - 1000) } });
    const expired = await quoteCatalog(request);
    assert.equal(expired.quote.promotion, 0);
    assert.equal(expired.quote.discount, 300);
    await assert.rejects(quoteCatalog({ ...request, items: [{ id: product.id, quantity: 1 }, { id: kit.id, quantity: 1 }] }), /nos kits supera o estoque/);

    async function openOrder(id: string, fulfillment: "PICKUP" | "DELIVERY") {
      const input = { items: [{ id, quantity: 1 }], payment: "CARD", fulfillment, region: fulfillment === "DELIVERY" ? { city: "Recife", district: "Boa Viagem", state: "PE" } : null };
      const { quote } = await quoteCatalog(input);
      const accepted = { ...input, acceptedKey: quote.key, requestId: randomUUID() };
      const [a, b] = await Promise.all([submitCatalogOrder(accepted), submitCatalogOrder(accepted)]);
      assert.ok(a.code);
      assert.equal(a.code, b.code);
      const order = await prisma.catalogOrder.findUniqueOrThrow({ where: { code: a.code } });
      created.push(order.id);
      return order;
    }

    const delivery = await openOrder(kit.id, "DELIVERY");
    const pickup = await openOrder(kit.id, "PICKUP");
    assert.equal(delivery.fee, null);
    assert.equal(pickup.fee, 0);
    assert.equal(pickup.leadTime, "Até 1 hora após a confirmação");
    await assert.rejects(advanceCatalogOrder(pickup.id, "TO_PREPARE"), /Confirme o pedido/);
    await assert.rejects(recordCatalogPayment(pickup.id, true), /Confirme o pedido/);
    await assert.rejects(confirmCatalogOrder(delivery.id, null), /frete combinado/);
    await assert.rejects(confirmCatalogOrder(delivery.id, 800), /prazo combinado/);
    const race = await Promise.allSettled([confirmCatalogOrder(delivery.id, 800, "Amanhã até 14h"), confirmCatalogOrder(pickup.id, null)]);
    assert.equal(race.filter(result => result.status === "fulfilled").length, 1);
    assert.equal((await prisma.catalogProduct.findUniqueOrThrow({ where: { id: product.id } })).stock, 0);
    const confirmed = await prisma.catalogOrder.findFirstOrThrow({ where: { id: { in: created }, status: "CONFIRMED" } });
    const rankingTime = new Date();
    const ranking = await monthlyCatalogSales([kit.id], rankingTime);
    assert.equal(ranking[0]?.productId, kit.id);
    assert.equal(ranking[0]?._sum.quantity, 1);
    await prisma.catalogOrder.update({ where: { id: confirmed.id }, data: { confirmedAt: new Date(storeMonthStart(rankingTime).getTime() - 1) } });
    assert.deepEqual(await monthlyCatalogSales([kit.id], rankingTime), []);
    await prisma.catalogOrder.update({ where: { id: confirmed.id }, data: { confirmedAt: confirmed.confirmedAt } });
    await confirmCatalogOrder(confirmed.id, null);
    await recordCatalogPayment(confirmed.id, true);
    const paidAt = (await prisma.catalogOrder.findUniqueOrThrow({ where: { id: confirmed.id } })).paidAt;
    assert.ok(paidAt);
    await recordCatalogPayment(confirmed.id, true);
    assert.deepEqual((await prisma.catalogOrder.findUniqueOrThrow({ where: { id: confirmed.id } })).paidAt, paidAt);
    await recordCatalogPayment(confirmed.id, false);
    assert.equal((await prisma.catalogOrder.findUniqueOrThrow({ where: { id: confirmed.id } })).paidAt, null);
    const ready = confirmed.fulfillment === "DELIVERY" ? "OUT_FOR_DELIVERY" : "READY_FOR_PICKUP";
    await advanceCatalogOrder(confirmed.id, "TO_PREPARE");
    assert.equal((await prisma.catalogOrder.findUniqueOrThrow({ where: { id: confirmed.id } })).progress, ready);
    await assert.rejects(advanceCatalogOrder(confirmed.id, "TO_PREPARE"), /mudou de etapa/);
    await advanceCatalogOrder(confirmed.id, ready);
    assert.equal((await prisma.catalogOrder.findUniqueOrThrow({ where: { id: confirmed.id } })).progress, "COMPLETED");
    assert.equal((await prisma.catalogProduct.findUniqueOrThrow({ where: { id: product.id } })).stock, 0);
    await cancelCatalogOrder(confirmed.id, true);
    await cancelCatalogOrder(confirmed.id, true);
    assert.deepEqual(await monthlyCatalogSales([kit.id], rankingTime), []);
    assert.equal((await prisma.catalogProduct.findUniqueOrThrow({ where: { id: product.id } })).stock, 2);
    console.log("Catálogo: máscaras, promoções, descontos, frete, kits, criação idempotente, confirmação concorrente, prazos, fila, ranking mensal e devolução passaram.");
  } finally {
    await prisma.catalogOrder.deleteMany({ where: { id: { in: created } } });
    await prisma.catalogProduct.delete({ where: { id: kit.id } });
    await prisma.catalogProduct.delete({ where: { id: product.id } });
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
