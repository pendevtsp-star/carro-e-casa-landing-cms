import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { prisma } from "../src/lib/prisma";
import { cancelCatalogOrder, confirmCatalogOrder, findActiveCatalogCoupon, quoteCatalog, submitCatalogOrder } from "../src/lib/catalog-orders";
import { deliveryKey, merchandiseTotal, money, orderMessage, paymentOptions } from "../src/lib/catalog";

async function main() {
  const database = new URL(process.env.DATABASE_URL ?? "");
  assert.deepEqual([database.hostname, database.port, database.pathname], ["127.0.0.1", "55439", "/catalog_preview"]);

  const settings = await prisma.catalogSetting.findUniqueOrThrow({ where: { id: "main" } });
  assert.equal(settings.enabled, true);
  const code = "TEST-" + randomUUID().slice(0, 8).toUpperCase();
  const internalCode = "000-" + code;
  const percent = code + "-PERCENT";
  const fixed = code + "-FIXED";
  const limited = code + "-ONCE";
  const now = new Date();
  const validFrom = new Date(now.getTime() - 60_000);
  const validUntil = new Date(now.getTime() + 600_000);
  const city = "Cidade " + code;
  const region = { city, district: "Bairro de teste", state: "AL" } as const;
  const requestId = randomUUID();
  const requestIds = [requestId];

  try {
    const product = await prisma.catalogProduct.create({ data: {
      code, slug: code.toLowerCase(), name: "Produto de teste de cupom",
      summary: "Produto fictício.", description: "Produto fictício.", imageUrl: "",
      price: 10000, promotionPrice: 8000, pixDiscount: true, stackDiscount: true, stock: 6, active: true,
    } });
    await prisma.catalogProduct.update({ where: { id: product.id }, data: { code: internalCode } });
    await prisma.catalogCoupon.createMany({ data: [
      { code: percent, kind: "PERCENT", amount: 1000 },
      { code: fixed, kind: "FIXED", amount: 99999 },
      { code: limited, kind: "FIXED", amount: 500, validFrom, validUntil, oncePerCustomer: true },
    ] });
    await prisma.catalogDeliveryZone.create({ data: { ...region, key: deliveryKey(region), fee: 1200 } });

    const payment = settings.pixEnabled ? "PIX" : paymentOptions(settings)[0] ?? null;
    const input = {
      items: [{ id: product.id, quantity: 2 }],
      payment, installments: payment === "CARD_INSTALLMENTS" ? 2 : null,
      fulfillment: "DELIVERY", region,
    };
    const base = (await quoteCatalog(input)).quote;
    assert.equal(base.couponCode, null);
    assert.equal(base.couponDiscount, 0);
    assert.equal(base.promotion, 4000);
    if (payment === "PIX") assert.equal(base.discount, Math.round(8000 * settings.pixRate / 10_000) * 2);

    assert.equal((await findActiveCatalogCoupon(" " + percent.toLowerCase() + " ")).code, percent);
    const request = { ...input, couponCode: percent.toLowerCase() };
    const { quote } = await quoteCatalog(request);
    const savings = Math.round(merchandiseTotal(base) / 10);
    assert.equal(quote.couponDiscount, savings);
    assert.equal(quote.total, merchandiseTotal(base) - savings + 1200);
    assert.ok(orderMessage("CC-TEST", quote, { name: "Cliente fictício", phone: "(82) 99999-9999" })
      .includes("Cupom " + percent + " −" + money(savings)));

    const fixedQuote = (await quoteCatalog({ ...input, couponCode: fixed })).quote;
    assert.equal(fixedQuote.couponDiscount, merchandiseTotal(base));
    assert.equal(fixedQuote.total, 1200);
    await assert.rejects(quoteCatalog({ ...input, couponCode: code }), /Cupom inválido ou inativo/);

    const external = { ...request, region: { ...region, district: "Outro bairro" } };
    const open = (await quoteCatalog(external)).quote;
    assert.equal(open.total, null);
    assert.equal(merchandiseTotal(open), merchandiseTotal(base) - savings);
    const accepted = { ...external, requestId, acceptedKey: open.key };
    const order = await submitCatalogOrder(accepted);
    assert.ok(order.code);
    const contact = { name: "Cliente fictício", phone: "(82) 99999-9999" };
    const itemText = `2 × [Cód. ${internalCode}] ${product.name} — ${money(20000)}`;
    assert.ok(orderMessage(order.code, order.quote, contact).split("\n").includes(itemText));

    await prisma.catalogProduct.update({ where: { id: product.id }, data: { code } });
    await prisma.catalogCoupon.update({ where: { code: percent }, data: { active: false } });
    await assert.rejects(quoteCatalog(request), /Cupom inválido ou inativo/);
    const retried = await submitCatalogOrder(accepted);
    assert.equal(retried.code, order.code);
    assert.equal(retried.quote.couponDiscount, savings);
    assert.ok(orderMessage(retried.code, retried.quote, contact).split("\n").includes(itemText));

    const saved = await prisma.catalogOrder.findUniqueOrThrow({ where: { requestId } });
    assert.equal(saved.couponCode, percent);
    assert.equal(saved.couponDiscount, savings);
    await confirmCatalogOrder(saved.id, 1200, "Até um dia útil");
    const confirmed = await prisma.catalogOrder.findUniqueOrThrow({ where: { requestId } });
    assert.equal(confirmed.total, quote.total);
    assert.equal(confirmed.status, "CONFIRMED");

    await assert.rejects(findActiveCatalogCoupon(limited, new Date(validFrom.getTime() - 1)), /período de validade/);
    assert.equal((await findActiveCatalogCoupon(limited, validFrom)).code, limited);
    await assert.rejects(findActiveCatalogCoupon(limited, validUntil), /cupom venceu/i);
    await assert.rejects(quoteCatalog({ ...input, couponCode: limited }), /telefone com DDD/);

    const buyer = { name: "Cliente fictício", phone: "(82) 99999-9999", address: null, company: null, remember: false };
    const limitedInput = { ...input, couponCode: limited, fulfillment: "PICKUP", region: null };
    const minimum = merchandiseTotal(base);
    await prisma.catalogCoupon.update({ where: { code: limited }, data: { minimumAmount: minimum + 1 } });
    await assert.rejects(quoteCatalog({ ...input, couponCode: limited }, buyer.phone), /exige.*após os outros descontos/);
    await prisma.catalogCoupon.update({ where: { code: limited }, data: { minimumAmount: minimum } });
    const allowed = (await quoteCatalog(limitedInput, buyer.phone)).quote;
    assert.equal(allowed.couponDiscount, 500);
    const attempts = [randomUUID(), randomUUID()];
    requestIds.push(...attempts);
    const results = await Promise.allSettled(attempts.map(requestId =>
      submitCatalogOrder({ ...limitedInput, requestId, acceptedKey: allowed.key }, { buyer }),
    ));
    const successes = results.flatMap(result => result.status === "fulfilled" ? [result.value] : []);
    const failures = results.flatMap(result => result.status === "rejected" ? [result.reason] : []);
    assert.equal(successes.length, 1);
    assert.ok(successes[0].code);
    assert.equal(failures.length, 1);
    assert.match(String(failures[0]), /já foi usado/);
    await assert.rejects(quoteCatalog(limitedInput, "+55 (82) 99999-9999"), /já foi usado/);
    assert.equal((await quoteCatalog(limitedInput, "(82) 98888-8888")).quote.couponDiscount, 500);

    const used = await prisma.catalogOrder.findUniqueOrThrow({ where: { code: successes[0].code } });
    assert.equal(used.couponSingleUse, true);
    assert.notEqual(used.couponCustomerKey, "82999999999");
    await cancelCatalogOrder(used.id, false);
    assert.equal((await quoteCatalog(limitedInput, buyer.phone)).quote.couponDiscount, 500);

    console.log("Cupons: cálculo, WhatsApp, validade, mínimo e uso único verificados, incluindo concorrência e cancelamento.");
  } finally {
    await prisma.catalogOrder.deleteMany({ where: { requestId: { in: requestIds } } });
    await prisma.catalogCoupon.deleteMany({ where: { code: { in: [percent, fixed, limited] } } });
    await prisma.catalogDeliveryZone.deleteMany({ where: { key: deliveryKey(region) } });
    await prisma.catalogProduct.deleteMany({ where: { code: { in: [code, internalCode] } } });
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
