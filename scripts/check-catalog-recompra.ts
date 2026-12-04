
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { prisma } from "../src/lib/prisma";
import { buyerSchema, companyMessage, formatCnpj, isValidCnpj } from "../src/lib/catalog-buyers";
import { createRecoveryLink, findPreviousOrders, forgetCatalogDevice, redeemRecoveryLink } from "../src/lib/catalog-customers";
import { cancelCatalogOrder, confirmCatalogOrder, quoteCatalog, submitCatalogOrder } from "../src/lib/catalog-orders";

async function main() {
  const database = new URL(process.env.DATABASE_URL ?? "");
  assert.equal(database.hostname, "127.0.0.1");
  assert.equal(database.pathname, "/catalog_preview");
  const simulated = "12.ABC.345/01DE-35";
  assert.equal(isValidCnpj(simulated), true);
  assert.equal(isValidCnpj("04.252.011/0001-10"), true);
  assert.equal(isValidCnpj("00.000.000/0000-00"), false);
  assert.equal(isValidCnpj("12.ABC.345/01DE-34"), false);
  assert.equal(formatCnpj("12abc34501de35"), simulated);

  const address = { city: "Maceió", state: "AL", district: "Ponta Verde", street: "Rua Teste", number: "10", complement: "", cep: "57035-160" };
  const buyer = {
    name: "Cliente Exemplo", phone: "(82) 90000-0010", address,
    company: { cnpj: simulated, name: "Empresa Exemplo Ltda.", delivery: "WHATSAPP", email: null },
    remember: true,
  };
  assert.match(companyMessage(buyerSchema.parse(buyer).company!), /12\.ABC\.345\/01DE-35/);

  const itemCode = "RECOMPRA-" + randomUUID().slice(0, 8);
  const product = await prisma.catalogProduct.create({ data: {
    name: "Item para teste de recompra", code: itemCode, slug: itemCode.toLowerCase(),
    description: "Teste de recompra", summary: "Teste de recompra", imageUrl: "/generated/carousel-auto-care.png",
    active: true, price: 3900, stock: 10,
  }});
  const orderIds: string[] = [];
  const customerIds = new Set<string>();
  try {
    const request = { items: [{ id: product.id, quantity: 1 }], payment: "PIX", fulfillment: "DELIVERY", region: address };
    async function order(buyerValue: unknown, token?: string) {
      const { quote } = await quoteCatalog(request);
      const result = await submitCatalogOrder({ ...request, requestId: randomUUID(), acceptedKey: quote.key }, { buyer: buyerValue, token });
      assert.ok(result.code);
      const row = await prisma.catalogOrder.findUniqueOrThrow({ where: { code: result.code } });
      orderIds.push(row.id);
      if (row.repeatCustomerId) customerIds.add(row.repeatCustomerId);
      return { row, device: result.device };
    }

    const pj = await order(buyer);
    assert.ok(pj.device);
    assert.equal(pj.row.buyerType, "COMPANY");
    assert.equal(pj.row.invoiceDelivery, "WHATSAPP");
    const phone = { kind: "PHONE", value: "82900000010" };
    const cnpj = { kind: "CNPJ", value: simulated.toLowerCase() };
    assert.deepEqual(await findPreviousOrders(phone, pj.device), []);
    assert.equal(await createRecoveryLink(pj.row.id), null);
    await confirmCatalogOrder(pj.row.id, null);
    assert.deepEqual(await findPreviousOrders(phone), []);
    assert.deepEqual(await findPreviousOrders(cnpj), []);
    assert.deepEqual(await findPreviousOrders({ ...phone, value: "82900000080" }, pj.device), []);
    assert.equal((await findPreviousOrders(cnpj, pj.device))[0].buyer.company?.name, "Empresa Exemplo Ltda.");
    assert.equal((await findPreviousOrders(phone, pj.device))[0].buyer.address?.number, "10");

    const pf = await order({ ...buyer, name: "Outro Comprador", company: null }, pj.device);
    assert.equal(pf.row.repeatCustomerId, pj.row.repeatCustomerId);
    await confirmCatalogOrder(pf.row.id, null);
    const suggestions = await findPreviousOrders(phone, pj.device);
    assert.equal(suggestions.length, 2);
    assert.equal(suggestions[0].buyer.name, "Outro Comprador");
    assert.equal((await findPreviousOrders(cnpj, pj.device))[0].buyer.name, "Cliente Exemplo");

    const freshBrowser = await order({ ...buyer, name: "Cadastro sem vínculo" });
    assert.ok(freshBrowser.device);
    assert.notEqual(freshBrowser.row.repeatCustomerId, pj.row.repeatCustomerId);
    assert.deepEqual(await findPreviousOrders(cnpj, freshBrowser.device), []);
    const guest = await order({ ...buyer, remember: false });
    assert.equal(guest.row.repeatDetails, null);
    assert.equal(guest.row.repeatCustomerId, null);
    assert.equal(guest.row.buyerType, "COMPANY");

    const recovery = await createRecoveryLink(pj.row.id);
    assert.ok(recovery);
    const token = recovery.split("#")[1];
    assert.deepEqual(await findPreviousOrders(phone, token), []);
    const devices = await Promise.all([redeemRecoveryLink(token), redeemRecoveryLink(token)]);
    const restored = devices.filter(Boolean);
    assert.equal(restored.length, 1);
    assert.ok(restored[0]);
    assert.equal((await findPreviousOrders(cnpj, restored[0]))[0].buyer.company?.cnpj, "12ABC34501DE35");
    await forgetCatalogDevice(restored[0]);
    assert.deepEqual(await findPreviousOrders(phone, restored[0]), []);
    await cancelCatalogOrder(pj.row.id, true);
    assert.deepEqual(await findPreviousOrders(cnpj, pj.device), []);
    console.log("Recompra: CNPJ numérico e alfanumérico, PF/PJ, consentimento, isolamento por aparelho, busca, recuperação única e cancelamento passaram.");
  } finally {
    await prisma.catalogOrder.deleteMany({ where: { id: { in: orderIds } } });
    await prisma.catalogCustomer.deleteMany({ where: { id: { in: [...customerIds] } } });
    await prisma.catalogProduct.delete({ where: { id: product.id } });
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
