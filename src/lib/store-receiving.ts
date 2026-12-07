import { prisma } from "@/lib/prisma";
import { parseGoodsInvoice, maxUnitCost } from "@/lib/store-receiving-xml";
import { maxPhysicalStock, StoreError } from "@/lib/store-stock";
import { receivePurchaseLines } from "@/lib/store-purchases";
import { sameReceivingUnit } from "@/lib/store-units";

type Invoice = ReturnType<typeof parseGoodsInvoice>;
type Count = { item: number; code: string; quantity: number; unitCost: number | null };

export async function receiveGoods(invoice: Invoice, counts: Count[], operator: string, purchaseId?: string) {
  const picked = new Map(counts.map(count => [count.item, count]));
  if (counts.length !== invoice.lines.length || picked.size !== invoice.lines.length || !counts.some(count => count.quantity > 0)
    || invoice.lines.some(line => !picked.has(line.item))) throw new StoreError("Confira a quantidade recebida em cada item da nota.");

  return prisma.$transaction(async tx => {
    const inserted = await tx.storeGoodsReceipt.createMany({
      data: { key: invoice.key, number: invoice.number, supplier: invoice.supplier, supplierTaxId: invoice.taxId,
        total: invoice.total, receivedBy: operator, lines: [] },
      skipDuplicates: true,
    });
    if (!inserted.count) return false;
    const products = await tx.catalogProduct.findMany({
      where: { archivedAt: null, isKit: false, code: { in: counts.filter(count => count.quantity).map(count => count.code) } },
      select: { id: true, code: true, name: true, inventoryUnit: true },
    });
    const byCode = new Map(products.map(product => [product.code, product]));
    const totals = new Map<string, { quantity: number; cost: number; name: string }>();
    const lines = invoice.lines.map(fiscal => {
      const count = picked.get(fiscal.item)!;
      const { quantity } = count;
      const product = quantity ? byCode.get(count.code) : undefined;
      if (!quantity) return { ...fiscal, received: 0, productCode: null, receivedUnit: null, receivedCost: null };
      if (!product) throw new StoreError("Selecione um produto do estoque para o item " + fiscal.item + ".");
      const converted = !sameReceivingUnit(fiscal.unit, product.inventoryUnit) || !Number.isInteger(fiscal.quantity);
      const cost = converted ? count.unitCost : fiscal.cost;
      if (cost === null || !Number.isSafeInteger(cost) || cost < 0 || cost > maxUnitCost)
        throw new StoreError("Informe o custo por " + product.inventoryUnit + " do item " + fiscal.item + ".");
      if (!converted && quantity > fiscal.quantity)
        throw new StoreError("A quantidade recebida supera a da nota no item " + fiscal.item + ".");
      const total = totals.get(product.id) ?? { quantity: 0, cost: 0, name: product.name };
      total.quantity += quantity;
      total.cost += quantity * cost;
      if (total.quantity > maxPhysicalStock) throw new StoreError("A quantidade supera o limite de " + product.name + ".");
      totals.set(product.id, total);
      return { ...fiscal, received: quantity, productCode: product.code, receivedUnit: product.inventoryUnit, receivedCost: cost };
    });
    if (purchaseId) await receivePurchaseLines(tx, purchaseId, invoice.taxId, totals);
    for (const [productId, total] of [...totals].sort(([left], [right]) => left.localeCompare(right))) {
      const [product] = await tx.$queryRaw<{ physicalStock: number | null }[]>`
        SELECT "physicalStock" FROM "CatalogProduct"
        WHERE id = ${productId} AND "archivedAt" IS NULL AND "isKit" = false FOR UPDATE
      `;
      if (!product) throw new StoreError("O produto " + total.name + " foi removido. Confira novamente.");
      if (product.physicalStock === null) throw new StoreError("Registre o saldo anterior de " + total.name + " no estoque antes desta entrada.");
      const balance = product.physicalStock + total.quantity;
      if (balance > maxPhysicalStock) throw new StoreError("O saldo supera o limite de " + total.name + ".");
      await tx.catalogProduct.update({ where: { id: productId }, data: { physicalStock: balance } });
      await tx.storeStockMovement.create({ data: {
        productId, kind: "GOODS_RECEIPT", difference: total.quantity, balance, operator,
        reference: invoice.key, note: "NF-e " + invoice.number,
      } });
      const purchaseCost = Math.round(total.cost / total.quantity);
      if (purchaseCost > 0) await tx.storeProductPricing.upsert({
        where: { productId }, update: { purchaseCost, updatedBy: operator },
        create: { productId, purchaseCost, purchaseFees: 0, overhead: 0, taxes: 0, sellingFees: 0, profitMargin: 0, updatedBy: operator },
      });
    }
    await tx.storeGoodsReceipt.update({ where: { key: invoice.key }, data: { lines, purchaseId } });
    return true;
  }, { timeout: 60_000 });
}
