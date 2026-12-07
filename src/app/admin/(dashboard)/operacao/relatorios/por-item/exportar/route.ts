import { requireCapability } from "@/lib/admin-auth";
import { adminCsv } from "@/lib/admin-csv";
import { itemChannels, itemSalesFilters, itemStatuses, storeItemSales } from "@/lib/store-item-sales";
import { storeDateTime } from "@/lib/store-labels";

const decimal = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false });

export async function GET(request: Request) {
  await requireCapability("manageStore");
  const filters = itemSalesFilters(Object.fromEntries(new URL(request.url).searchParams));
  if (filters.de > filters.ate) return new Response("A data final deve ser igual ou posterior à inicial.", { status: 400 });
  const rows = await storeItemSales(filters);
  return adminCsv("vendas-por-item-" + filters.de + "-a-" + filters.ate + ".csv", [
    ["Referência", "Venda de balcão", "Canal", "Data", "Situação", "Cliente", "Operador", "Código do produto", "Produto",
      "Quantidade", "Preço unitário (R$)", "Total do item sem descontos do pedido e frete (R$)"],
    ...rows.map(row => [
      row.reference, row.saleReference === row.reference ? null : row.saleReference, itemChannels[row.channel], storeDateTime.format(row.at),
      itemStatuses[row.status].label, row.customer, row.operator, row.code, row.product, row.quantity,
      decimal.format(row.price / 100), decimal.format(row.amount / 100),
    ]),
  ]);
}
