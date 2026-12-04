import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { normalizeRegion, paymentOptions, uncategorized } from "../src/lib/catalog";
import { removeCatalogCategory, writeCatalogCategory } from "../src/lib/catalog-categories";
import { catalogDetail } from "../src/lib/catalog-data";
import { cancelCatalogOrder, confirmCatalogOrder, quoteCatalog, submitCatalogOrder } from "../src/lib/catalog-orders";
import { prisma } from "../src/lib/prisma";

async function main() {
  const url = new URL(process.env.DATABASE_URL ?? "");
  assert.deepEqual([url.hostname, url.port, url.pathname], ["127.0.0.1", "55439", "/catalog_preview"]);

  const code = "TEST-CAT-" + randomUUID().slice(0, 8);
  const initial = "Categoria " + code;
  const renamed = "Categoria renomeada " + code;
  const requestId = randomUUID();
  const productData = { name: "Item fictício", description: "", summary: "", imageUrl: "", price: 1000, stock: 4, active: true };
  try {
    await assert.rejects(writeCatalogCategory("sem   categória"), /categoria fixa/);
    await assert.rejects(writeCatalogCategory(initial, uncategorized), /categoria fixa/);
    await assert.rejects(removeCatalogCategory(uncategorized, "move", 0), /categoria fixa/);
    await writeCatalogCategory(initial);
    assert.equal(await prisma.catalogProduct.count({ where: { category: initial } }), 0);
    await assert.rejects(writeCatalogCategory(normalizeRegion(initial)), /Já existe/);

    const product = await prisma.catalogProduct.create({
      data: { ...productData, category: initial, code, slug: code.toLowerCase() },
    });
    const kit = await prisma.catalogProduct.create({
      data: {
        ...productData, code: code + "-KIT", slug: code.toLowerCase() + "-kit", isKit: true,
        components: { create: { productId: product.id, quantity: 1 } },
      },
    });
    assert.equal(kit.category, uncategorized);

    const item = () => prisma.catalogProduct.findUniqueOrThrow({ where: { id: product.id } });
    await writeCatalogCategory(renamed, initial);
    assert.equal((await item()).category, renamed);
    await assert.rejects(removeCatalogCategory(renamed, "archive", 0), /quantidade de itens mudou/);
    assert.equal((await item()).archivedAt, null);
    assert.equal((await item()).category, renamed);
    await removeCatalogCategory(renamed, "move", 1);
    assert.equal((await item()).category, uncategorized);
    assert.equal((await item()).active, true);
    assert.equal(await prisma.catalogCategory.findUnique({ where: { name: renamed } }), null);

    const settings = await prisma.catalogSetting.findUniqueOrThrow({ where: { id: "main" } });
    const payment = paymentOptions(settings)[0] ?? null;
    const input = {
      items: [{ id: product.id, quantity: 1 }], payment, installments: payment === "CARD_INSTALLMENTS" ? 2 : null,
      fulfillment: "PICKUP", region: null,
    };
    const { quote } = await quoteCatalog(input);
    const order = await submitCatalogOrder({ ...input, requestId, acceptedKey: quote.key });
    assert.ok(order.code);
    await writeCatalogCategory(initial);
    await prisma.catalogProduct.update({ where: { id: product.id }, data: { category: initial } });
    await removeCatalogCategory(initial, "archive", 1);
    assert.ok((await item()).archivedAt);
    assert.equal(await catalogDetail(product.slug), null);
    assert.ok(await catalogDetail(kit.slug));
    await assert.rejects(quoteCatalog(input), /retirado do catálogo/);
    await assert.rejects(quoteCatalog({ ...input, items: [{ id: kit.id, quantity: 1 }] }), /Quantidade indisponível/);

    const saved = await prisma.catalogOrder.findUniqueOrThrow({ where: { requestId }, include: { lines: true } });
    assert.equal(saved.lines[0].code, code);
    await confirmCatalogOrder(saved.id, null, "Até uma hora");
    assert.equal((await item()).stock, 3);
    await cancelCatalogOrder(saved.id, true);
    assert.equal((await item()).stock, 4);
    console.log("Categorias: criação, edição em cascata, categoria fixa, movimentação, exclusão e histórico verificados.");
  } finally {
    await prisma.catalogOrder.deleteMany({ where: { requestId } });
    await prisma.catalogProduct.deleteMany({ where: { code: code + "-KIT" } });
    await prisma.catalogProduct.deleteMany({ where: { code } });
    await prisma.catalogCategory.deleteMany({ where: { name: { in: [initial, renamed] } } });
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
