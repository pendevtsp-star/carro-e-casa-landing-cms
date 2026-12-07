import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { canAccessAdminPath } from "../src/lib/admin-permissions";
import { prisma } from "../src/lib/prisma";
import { healthFilters, storeHealth } from "../src/lib/store-health";
import { closeStoreCash, findCounterProducts, openStoreCash, recordCounterSale, returnCounterSale } from "../src/lib/store-operations";
import { receiveGoods } from "../src/lib/store-receiving";
import { parseGoodsInvoice } from "../src/lib/store-receiving-xml";

async function main() {
  const db = new URL(process.env.DATABASE_URL ?? "");
  assert.equal(db.hostname, "127.0.0.1");
  assert.equal(db.pathname, "/carro_gestao_test");
  assert.equal(healthFilters({}, new Date("2026-12-01T02:59:59.000Z")).month, "2026-11");
  assert.equal(healthFilters({ mes: "2026-11" }, new Date("2026-12-01T03:00:00.000Z")).end.toISOString(), "2026-12-01T03:00:00.000Z");
  assert.equal(canAccessAdminPath("stock", "/admin/operacao/entradas"), true);
  assert.equal(canAccessAdminPath("stock", "/admin/operacao/saude"), false);
  assert.equal(canAccessAdminPath("seller", "/admin/operacao/clientes"), true);

  const ref = randomUUID().slice(0, 8);
  const code = "XML-" + ref;
  const key = ("352612" + BigInt("0x" + randomUUID().replaceAll("-", "")).toString()).padEnd(44, "0").slice(0, 44);
  const category = await prisma.catalogCategory.upsert({ where: { name: "Saúde de teste" },
    create: { name: "Saúde de teste", key: "saude-teste" }, update: {} });
  const product = await prisma.catalogProduct.create({ data: {
    code, slug: code.toLowerCase(), name: "Água de limpeza " + ref, category: category.name,
    summary: "", description: "", imageUrl: "", price: 25_000, stock: 2, physicalStock: 2,
    pricing: { create: { purchaseCost: 2200, purchaseFees: 300, overhead: 100, taxes: 0, sellingFees: 0, profitMargin: 2000, updatedBy: "Teste" } },
  } });
  const customer = await prisma.storeCustomer.create({ data: { name: "Cliente do teste", phone: "82" + String(BigInt("0x" + ref) % BigInt(1_000_000_000)).padStart(9, "0") } });
  const xml = `<nfeProc xmlns="http://www.portalfiscal.inf.br/nfe"><NFe><infNFe Id="NFe${key}">
      <ide><mod>55</mod><nNF>1234</nNF></ide><emit><CNPJ>12345678000100</CNPJ><xNome>Fornecedor &amp; Loja</xNome></emit>
      <det nItem="1"><prod><cProd>${code}</cProd><cEAN>SEM GTIN</cEAN><xProd>Teste XML</xProd><uCom>UN</uCom>
        <qCom>4.0000</qCom><vUnCom>12.3450000000</vUnCom></prod></det>
      <total><ICMSTot><vNF>49.38</vNF></ICMSTot></total></infNFe></NFe>
      <protNFe><infProt><chNFe>${key}</chNFe><cStat>100</cStat></infProt></protNFe></nfeProc>`;
  assert.throws(() => parseGoodsInvoice('<!DOCTYPE x SYSTEM "external.xml">' + xml));
  assert.throws(() => parseGoodsInvoice(xml.replace("<cStat>100", "<cStat>301")), /autoriza/);
  const invoice = parseGoodsInvoice(xml);
  assert.equal(invoice.supplier, "Fornecedor & Loja");
  assert.equal(invoice.lines[0].cost, 1235);
  await assert.rejects(receiveGoods(invoice, [{ item: 1, code, quantity: 5, unitCost: null }], "Teste"), /supera/);
  const receipts = await Promise.all([1, 2].map(() => receiveGoods(invoice, [{ item: 1, code, quantity: 3, unitCost: null }], "Teste")));
  assert.equal(receipts.filter(Boolean).length, 1);
  const received = await prisma.catalogProduct.findUniqueOrThrow({ where: { id: product.id }, include: { pricing: true } });
  assert.equal(received.physicalStock, 5);
  assert.equal(received.stock, 2);
  assert.equal(received.pricing?.purchaseCost, 1235);
  assert.equal(received.pricing?.profitMargin, 2000);
  assert.equal(received.pricing?.purchaseFees, 300);
  assert.equal((await prisma.storeStockMovement.count({ where: { productId: product.id, kind: "GOODS_RECEIPT" } })), 1);
  const matched = await findCounterProducts(ref + " agua");
  assert.equal(matched.products[0]?.id, product.id);
  assert.equal((await findCounterProducts(code)).exact, true);

  const settings = await prisma.catalogSetting.findUnique({ where: { id: "main" } });
  await prisma.catalogSetting.upsert({ where: { id: "main" }, create: { installmentsEnabled: true, maxInstallments: 4, minimumInstallment: 5000 },
    update: { installmentsEnabled: true, maxInstallments: 4, minimumInstallment: 5000 } });
  const cash = await openStoreCash(0, "Teste");
  try {
    const input = {
      sessionId: cash.id, requestId: randomUUID(), payment: "CREDIT" as const, cashReceived: null,
      customerId: customer.id, installments: 3, discount: 0, items: [{ id: product.id, quantity: 1, expectedPrice: 25_000 }],
    };
    const sale = await recordCounterSale(input, "Teste");
    assert.equal(sale.customerId, customer.id);
    assert.equal(sale.customerName, customer.name);
    assert.equal(sale.installments, 3);
    await assert.rejects(recordCounterSale({ ...input, installments: 5, requestId: randomUUID() }, "Teste"), /parcelas/);
    const filters = healthFilters({ canal: "balcao", categoria: category.name, saldo: "4" });
    const report = await storeHealth(filters);
    assert.equal(report.products.find(item => item.id === product.id)?.quantity, 1);
    assert.equal(report.low.find(item => item.id === product.id)?.stock, 4);
    const online = await storeHealth({ ...filters, channel: "online" });
    assert.equal(online.products.find(item => item.id === product.id)?.quantity, 0);
    const order = await prisma.catalogOrder.create({ data: {
      requestId: randomUUID(), code: "ONLINE-" + ref, quoteKey: ref, fulfillment: "PICKUP",
      status: "CONFIRMED", subtotal: 25_000, promotion: 0, discount: 0, fee: 0, total: 25_000,
      lines: { create: { productId: product.id, code, name: product.name, quantity: 1, unitPrice: 25_000, promotion: 0, discount: 0, components: [] } },
    } });
    const onlineFilters = { ...filters, channel: "online" } as const;
    assert.equal((await storeHealth(onlineFilters)).products.find(item => item.id === product.id)?.quantity, 0);
    await prisma.catalogOrder.update({ where: { id: order.id }, data: { paidAt: new Date() } });
    assert.equal((await storeHealth(onlineFilters)).products.find(item => item.id === product.id)?.quantity, 1);
    await returnCounterSale(sale.id, cash.id, "Devolução do teste", "Teste");
    assert.equal((await storeHealth(filters)).products.find(item => item.id === product.id)?.quantity, 0);
  } finally {
    await closeStoreCash(cash.id, 0, "Teste");
    if (settings) await prisma.catalogSetting.update({
      where: { id: "main" }, data: { installmentsEnabled: settings.installmentsEnabled, maxInstallments: settings.maxInstallments, minimumInstallment: settings.minimumInstallment },
    });
    else await prisma.catalogSetting.delete({ where: { id: "main" } });
  }
  console.log("Conferência NF-e, concorrência, custo do markup, alertas, vendas, busca, clientes e parcelas verificados.");
}

main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
