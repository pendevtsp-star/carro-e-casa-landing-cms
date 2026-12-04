import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { normalizeRegion, orderMessage, unitAmounts } from "../src/lib/catalog";
import { catalogDetail, publicProduct } from "../src/lib/catalog-data";
import { quoteCatalog, submitCatalogOrder } from "../src/lib/catalog-orders";
import { prisma } from "../src/lib/prisma";

async function main() {
  const url = new URL(process.env.DATABASE_URL ?? "");
  assert.equal(url.hostname, "127.0.0.1");
  assert.equal(url.pathname, "/catalog_preview");

  const suffix = randomUUID().slice(0, 8);
  const category = "Regra de teste " + suffix;
  const plainCode = "REGRA-" + suffix;
  const promoCode = plainCode + "-PROMO";
  const base = {
    name: "Produto fictício", summary: "", description: "", imageUrl: "",
    price: 3900, stock: 5, active: true,
  };
  const defaultRules = { pixRate: 500, cardRate: 200, pixAllProducts: false, cardAllProducts: false, paymentPromotionStack: null };
  const previousRules = await prisma.catalogSetting.findUniqueOrThrow({
    where: { id: "main" },
    select: { pixRate: true, cardRate: true, pixAllProducts: true, cardAllProducts: true, paymentPromotionStack: true },
  });
  const requests: string[] = [];
  try {
    await prisma.catalogSetting.update({ where: { id: "main" }, data: defaultRules });
    await prisma.catalogCategory.create({ data: { name: category, key: normalizeRegion(category) } });
    const plain = await prisma.catalogProduct.create({ data: { ...base, code: plainCode, slug: plainCode.toLowerCase() } });
    const promo = await prisma.catalogProduct.create({
      data: { ...base, code: promoCode, slug: promoCode.toLowerCase(), category, price: 6000, promotionPrice: 5000, pixDiscount: true },
    });
    const input = { items: [{ id: plain.id, quantity: 2 }, { id: promo.id, quantity: 1 }], fulfillment: "PICKUP", region: null };
    const pix = { ...input, payment: "PIX" };
    const card = { ...input, payment: "CARD" };

    const before = (await quoteCatalog(pix)).quote;
    assert.equal(before.discount, 0);
    const global = await prisma.catalogSetting.update({
      where: { id: "main" }, data: { pixAllProducts: true, cardAllProducts: true, paymentPromotionStack: false },
    });
    const general = (await quoteCatalog(pix)).quote;
    assert.equal(general.discount, 390);
    assert.equal((await quoteCatalog(card)).quote.discount, 156);
    assert.equal((await quoteCatalog({ ...card, payment: "DEBIT" })).quote.discount, 156);
    assert.equal((await quoteCatalog({ ...card, payment: "CREDIT" })).quote.discount, 156);

    await prisma.catalogCategory.update({
      where: { name: category }, data: { pixRate: 1000, cardRate: 0, paymentPromotionStack: true },
    });
    const fresh = (await quoteCatalog(pix)).quote;
    assert.equal(fresh.discount, 890);
    assert.equal(fresh.total, 11910);
    assert.equal((await quoteCatalog(card)).quote.discount, 156);
    const view = publicProduct((await catalogDetail(promo.slug))!, new Date());
    assert.equal(unitAmounts(view, global, "PIX").discount, 500);
    assert.equal(unitAmounts(view, global, "CARD").discount, 0);
    assert.equal((await quoteCatalog({ ...input, payment: "CARD_INSTALLMENTS", installments: 2 })).quote.discount, 0);

    const requestId = randomUUID();
    requests.push(requestId);
    const changed = await submitCatalogOrder({ ...pix, requestId, acceptedKey: general.key });
    assert.equal(changed.code, undefined);
    assert.equal(changed.quote.total, fresh.total);
    const placed = await submitCatalogOrder({ ...pix, requestId, acceptedKey: fresh.key });
    assert.ok(placed.code);
    assert.match(orderMessage(placed.code, placed.quote, { name: "Teste", phone: "(82) 90000-0000" }), /Desconto Pix −R\$\s*8,90/);

    await prisma.catalogCategory.update({
      where: { name: category }, data: { pixRate: null, cardRate: null, paymentPromotionStack: null },
    });
    assert.equal((await quoteCatalog(pix)).quote.discount, 390);
    assert.equal((await submitCatalogOrder({ ...pix, requestId, acceptedKey: fresh.key })).quote.discount, 890);
    console.log("Regras de pagamento: vitrine, prioridade, promoções, recálculo e WhatsApp verificados.");
  } finally {
    await prisma.catalogOrder.deleteMany({ where: { requestId: { in: requests } } });
    await prisma.catalogProduct.deleteMany({ where: { code: { in: [plainCode, promoCode] } } });
    await prisma.catalogCategory.deleteMany({ where: { name: category } });
    await prisma.catalogSetting.update({ where: { id: "main" }, data: previousRules });
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
