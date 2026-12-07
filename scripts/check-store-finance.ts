import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { prisma } from "../src/lib/prisma";
import { accountStatus, cancelAccount, createAccount, reverseSettlement, settleAccount, shopToday } from "../src/lib/store-finance";
import { changePurchase, savePurchase } from "../src/lib/store-purchases";
import { receiveGoods } from "../src/lib/store-receiving";
import type { parseGoodsInvoice } from "../src/lib/store-receiving-xml";
import { financeReport, reportFilters, salesReport } from "../src/lib/store-reports";

async function main() {
  const db = new URL(process.env.DATABASE_URL ?? "");
  assert.equal(db.hostname, "127.0.0.1");
  assert.equal(db.pathname, "/carro_gestao_test");
  const ref = randomUUID().slice(0, 10);
  const code = "COMPRA-" + ref;
  const operator = "Teste financeiro";
  const today = new Date(shopToday() + "T00:00:00.000Z");
  const supplier = await prisma.storeSupplier.create({ data: { name: "Fornecedor de teste " + ref } });
  const category = await prisma.catalogCategory.upsert({ where: { name: "Financeiro de teste" },
    create: { name: "Financeiro de teste", key: "financeiro-teste" }, update: {} });
  const product = await prisma.catalogProduct.create({ data: { code, name: code, slug: code.toLowerCase(), category: category.name,
    summary: "", description: "", imageUrl: "", price: 4500, physicalStock: 1, stock: 1 } });
  const draft = { requestId: randomUUID(), supplierId: supplier.id, expectedOn: today, notes: null,
    lines: [{ productId: product.id, quantity: 4, unitCost: 1800 }] };
  const order = await savePurchase(draft, operator);
  assert.equal(order.total, 7200);
  assert.equal((await savePurchase(draft, operator)).id, order.id);
  assert.equal((await prisma.catalogProduct.findUniqueOrThrow({ where: { id: product.id } })).physicalStock, 1);
  await changePurchase(order.id, "ORDERED", order.updatedAt.toISOString());
  const invoice = (item: number, quantity: number): ReturnType<typeof parseGoodsInvoice> => ({
    key: (BigInt("0x" + randomUUID().replaceAll("-", "")).toString() + "000000").slice(0, 43).padEnd(43, "0") + item,
    number: String(item), supplier: supplier.name, taxId: null, total: quantity * 1800,
    lines: [{ item: 1, code, name: product.name, unit: "UN", quantity, barcode: null, cost: 1800 }],
  });
  const first = invoice(1, 2);
  const counts = (quantity: number) => [{ item: 1, code, quantity, unitCost: null }];
  await assert.rejects(receiveGoods(invoice(7, 5), counts(5), operator, order.id), /fora do pedido/);
  assert.equal(await receiveGoods(first, counts(2), operator, order.id), true);
  assert.equal(await receiveGoods(first, counts(2), operator, order.id), false);
  const partial = await prisma.storePurchase.findUniqueOrThrow({ where: { id: order.id }, include: { lines: true } });
  assert.equal(partial.status, "ORDERED");
  assert.equal(partial.lines[0].received, 2);
  assert.equal(await receiveGoods(invoice(2, 2), counts(2), operator, order.id), true);
  assert.equal((await prisma.storePurchase.findUniqueOrThrow({ where: { id: order.id } })).status, "RECEIVED");
  assert.equal((await prisma.catalogProduct.findUniqueOrThrow({ where: { id: product.id } })).physicalStock, 5);
  await assert.rejects(receiveGoods(invoice(3, 1), counts(1), operator, order.id), /não está aguardando/);

  const title = { requestId: randomUUID(), direction: "PAYABLE" as const, description: "Compra de teste", counterparty: "",
    amount: 1, dueDate: today, receiptKey: first.key };
  const account = await createAccount(title, operator);
  assert.equal((await createAccount({ ...title, requestId: randomUUID() }, operator)).id, account.id);
  const invoiceAccount = await prisma.storeAccount.findUniqueOrThrow({ where: { id: account.id } });
  assert.equal(invoiceAccount.amount, 3600);
  assert.equal(invoiceAccount.supplierId, supplier.id);
  const amount = { id: account.id, requestId: randomUUID(), amount: 2500, settledOn: today, method: "PIX" as const };
  const competing = await Promise.allSettled([amount, { ...amount, requestId: randomUUID() }].map(data => settleAccount(data, operator)));
  const successes = competing.flatMap(result => result.status === "fulfilled" ? [result.value] : []);
  assert.equal(successes.length, 1);
  assert.equal((await settleAccount({ ...amount, requestId: successes[0].requestId }, operator)).id, successes[0].id);
  await assert.rejects(cancelAccount(account.id, "Teste", operator), /Estorne/);
  const period = reportFilters({ visao: "financeiro", tipo: "pagar" });
  assert.ok((await financeReport(period)).rows.some(row => row.id === successes[0].id));
  assert.equal(accountStatus(await prisma.storeAccount.findUniqueOrThrow({ where: { id: account.id } })), "Parcial");
  await reverseSettlement(account.id, successes[0].id, "Teste", operator);
  await reverseSettlement(account.id, successes[0].id, "Repetição", operator);
  await cancelAccount(account.id, "Teste", operator);
  assert.equal(accountStatus(await prisma.storeAccount.findUniqueOrThrow({ where: { id: account.id } })), "Cancelada");
  await assert.rejects(settleAccount({ ...amount, requestId: randomUUID() }, operator), /cancelada/);

  const receivable = await createAccount({
    requestId: randomUUID(), direction: "RECEIVABLE", amount: 5200, description: "Recebimento de teste", counterparty: "Cliente de teste", dueDate: today,
  }, operator);
  const receipt = await settleAccount({ id: receivable.id, requestId: randomUUID(), amount: 5200, method: "PIX", settledOn: today }, operator);
  const receiving = await financeReport(reportFilters({ visao: "financeiro", tipo: "receber" }));
  assert.ok(receiving.rows.some(row => row.id === receipt.id));
  assert.equal(receiving.outgoing, 0);

  const historical = new Date("2025-02-12T16:30:00.000Z");
  const filters = { mes: "2025-02", pagamento: "PIX" };
  const previous = await salesReport(reportFilters(filters));
  const cash = await prisma.storeCashSession.create({ data: { openedAt: historical, closedAt: historical, openedBy: operator, openingCash: 0 } });
  const counter = await prisma.storeSale.create({ data: { requestId: randomUUID(), cashSessionId: cash.id, payment: "PIX",
    subtotal: 5100, discount: 0, total: 5100, createdAt: historical, soldBy: operator } });
  const online = await prisma.catalogOrder.create({ data: { requestId: randomUUID(), code, quoteKey: ref, fulfillment: "PICKUP", status: "CONFIRMED",
    payment: "PIX", createdAt: historical, paidAt: historical, total: 5800, subtotal: 5800, discount: 0, promotion: 0, fee: 0 } });
  const [combined, balc, web] = await Promise.all(["unificado", "balcao", "online"].map(visao => salesReport(reportFilters({ ...filters, visao }))));
  assert.equal(combined.total - previous.total, 10_900);
  assert.equal(combined.total, balc.total + web.total);
  assert.ok(balc.rows.some(row => row.id === counter.id));
  assert.ok(web.rows.some(row => row.id === online.id));
  assert.ok(!web.rows.some(row => row.id === counter.id));
  console.log("Compras, entrada parcial e duplicidade, vínculo da NF-e, baixas concorrentes, estorno e relatórios por canal conferidos.");
}

main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
