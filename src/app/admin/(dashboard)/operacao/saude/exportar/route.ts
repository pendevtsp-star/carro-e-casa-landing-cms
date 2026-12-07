import { requireCapability } from "@/lib/admin-auth";
import { adminCsv } from "@/lib/admin-csv";
import { healthFilters, shopZone, storeHealth } from "@/lib/store-health";

const decimal = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false });
const date = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone: shopZone });

export async function GET(request: Request) {
  await requireCapability("manageStore");
  const query = Object.fromEntries(new URL(request.url).searchParams);
  const filters = healthFilters(query);
  const data = await storeHealth(filters);
  const suffix = "-" + filters.month + ".csv";
  if (query.tipo === "vendas") return adminCsv("vendas-diarias" + suffix, [
    ["Data", "Vendas", "Balcão (R$)", "Online (R$)", "Total (R$)"],
    ...data.timeline.map(day => [day.day + "/" + filters.month.slice(5) + "/" + filters.month.slice(0, 4), day.sales,
      decimal.format(day.counter / 100), decimal.format(day.online / 100), decimal.format((day.counter + day.online) / 100)]),
  ]);
  if (query.tipo === "estoque") return adminCsv("alertas-estoque.csv", [
    ["Alerta", "Código", "Produto", "Categoria", "Saldo", "Última movimentação"],
    ...(["Estoque baixo", "Sem movimentação", "Sem histórico"] as const).flatMap((label, index) =>
      [data.low, data.idle, data.untracked][index].map(item =>
        [label, item.code, item.name, item.category, item.stock, item.last ? date.format(item.last) : null])),
  ]);
  return adminCsv("vendas-por-produto" + suffix, [
    ["Mês", "Canal", "Código", "Produto", "Categoria atual", "Unidades vendidas", "Valor dos itens (R$)"],
    ...data.products.map(item => [filters.month, filters.channel, item.code, item.name, item.category, item.quantity, decimal.format(item.amount / 100)]),
  ]);
}
