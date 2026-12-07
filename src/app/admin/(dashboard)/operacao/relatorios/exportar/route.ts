import { requireCapability } from "@/lib/admin-auth";
import { adminCsv } from "@/lib/admin-csv";
import { accountStatus, displayDay, settlementMethods } from "@/lib/store-finance";
import { storeDateTime } from "@/lib/store-labels";
import { allSales, financeRows, reportFilters } from "@/lib/store-reports";
import { reportPayments } from "@/lib/store-sales";

const decimal = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false });
const cents = (value: number) => decimal.format(value / 100);
const direction = (value: string) => value === "PAYABLE" ? "A pagar" : "A receber";

export async function GET(request: Request) {
  await requireCapability("manageStore");
  const query = Object.fromEntries(new URL(request.url).searchParams);
  const filters = reportFilters(query);
  const suffix = "-" + filters.month + ".csv";
  if (filters.view !== "financeiro") {
    const sales = await allSales(filters);
    return adminCsv("vendas-" + filters.view + suffix, [
      ["Venda", "Canal", "Data", "Pagamento", "Parcelas", "Descontos (R$)", "Frete (R$)", "Total (R$)"],
      ...sales.map(sale => [sale.code, sale.channel === "online" ? "Loja online" : "Balcão", storeDateTime.format(sale.at),
        reportPayments[sale.payment], sale.installments, cents(sale.discount), cents(sale.fee), cents(sale.total)]),
    ]);
  }
  if (query.dados === "contas") {
    const titles = await financeRows(filters).titles;
    return adminCsv("contas-por-vencimento" + suffix, [
      ["Conta", "Tipo", "Cliente ou fornecedor", "Vencimento", "Situação atual", "Total (R$)", "Baixado (R$)", "Em aberto (R$)"],
      ...titles.map(item => [item.description, direction(item.direction), item.counterparty, displayDay(item.dueDate), accountStatus(item),
        cents(item.amount), cents(item.settled), item.canceledAt ? null : cents(item.amount - item.settled)]),
    ]);
  }
  const movements = await financeRows(filters).payments;
  return adminCsv("movimentacoes-financeiras" + suffix, [
    ["Conta", "Tipo", "Cliente ou fornecedor", "Data", "Pagamento", "Valor (R$)", "Situação", "Operador", "Estorno em", "Motivo do estorno"],
    ...movements.map(item => [item.account.description, direction(item.account.direction), item.account.counterparty, displayDay(item.settledOn),
      settlementMethods[item.method as keyof typeof settlementMethods] ?? item.method, cents(item.amount),
      item.reversedAt ? "Estornado" : "Registrado", item.operator, item.reversedAt ? storeDateTime.format(item.reversedAt) : null, item.reverseReason]),
  ]);
}
