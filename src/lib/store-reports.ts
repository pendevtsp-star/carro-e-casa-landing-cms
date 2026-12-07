import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { dayValue } from "@/lib/store-finance";
import { healthFilters, type HealthDay } from "@/lib/store-health";
import { recognizedSales, reportPayments, type ReportPayment } from "@/lib/store-sales";

export const reportViews = { unificado: "Vendas unificadas", online: "Vendas online", balcao: "Vendas de balcão", financeiro: "Financeiro" } as const;
export const reportPageSize = 25;

export function reportFilters(query: Record<string, unknown>) {
  const view = typeof query.visao === "string" && Object.hasOwn(reportViews, query.visao) ? query.visao as keyof typeof reportViews : "unificado";
  const period = healthFilters({ ...query, canal: view });
  const payment = typeof query.pagamento === "string" && Object.hasOwn(reportPayments, query.pagamento) ? query.pagamento as ReportPayment : undefined;
  const direction = query.tipo === "pagar" ? "PAYABLE" : query.tipo === "receber" ? "RECEIVABLE" : undefined;
  const page = typeof query.pagina === "string" && /^[1-9]\d{0,5}$/.test(query.pagina) ? Number(query.pagina) : 1;
  return { ...period, view, payment, direction, page } as const;
}

export type ReportFilters = ReturnType<typeof reportFilters>;
type SaleRow = {
  id: string; code: string; at: Date; total: number; discount: number; fee: number; installments: number | null;
  payment: ReportPayment; channel: "online" | "balcao";
};

function salesRows(tx: Prisma.TransactionClient, sales: Prisma.Sql, offset?: number) {
  const page = offset === undefined ? Prisma.empty : Prisma.sql`LIMIT ${reportPageSize} OFFSET ${offset}`;
  return tx.$queryRaw<SaleRow[]>`
    WITH sales AS (${sales})
    SELECT id, code, at, total, discount::float8, fee, installments, payment, channel
    FROM sales ORDER BY at DESC, channel, id DESC ${page}
  `;
}

export const allSales = (filters: ReportFilters) => salesRows(prisma, recognizedSales(filters, filters.payment));

export async function salesReport(filters: ReportFilters) {
  const sales = recognizedSales(filters, filters.payment);
  return prisma.$transaction(async tx => {
    const byMethod = await tx.$queryRaw<{ payment: ReportPayment; count: number; amount: number; discounts: number }[]>`
      WITH sales AS (${sales})
      SELECT payment, COUNT(*)::float8 AS count, SUM(total)::float8 AS amount, SUM(discount)::float8 AS discounts
      FROM sales GROUP BY payment ORDER BY amount DESC
    `;
    const count = byMethod.reduce((sum, row) => sum + row.count, 0);
    const pages = Math.max(1, Math.ceil(count / reportPageSize));
    const page = Math.min(filters.page, pages);
    const rows = await salesRows(tx, sales, (page - 1) * reportPageSize);
    const points = await tx.$queryRaw<HealthDay[]>`
      WITH sales AS (${sales})
      SELECT EXTRACT(DAY FROM (at - INTERVAL '3 hours'))::int AS day, COUNT(*)::float8 AS sales,
        COALESCE(SUM(total) FILTER (WHERE channel = 'balcao'), 0)::float8 AS counter,
        COALESCE(SUM(total) FILTER (WHERE channel = 'online'), 0)::float8 AS online
      FROM sales GROUP BY 1 ORDER BY 1
    `;
    const days = Math.ceil((Math.min(filters.end.valueOf(), filters.now.valueOf()) - filters.start.valueOf()) / 86_400_000);
    const byDay = new Map(points.map(point => [point.day, point]));
    const timeline = Array.from({ length: days }, (_, i) => byDay.get(i + 1) ?? { day: i + 1, counter: 0, online: 0, sales: 0 });
    return { count, page, pages, timeline, byMethod, rows,
      total: byMethod.reduce((sum, row) => sum + row.amount, 0), discounts: byMethod.reduce((sum, row) => sum + row.discounts, 0) };
  }, { isolationLevel: "RepeatableRead" });
}

const financeAccountSelection = {
  id: true, description: true, counterparty: true, direction: true, amount: true, settled: true, dueDate: true, canceledAt: true,
} as const;

export function movementSelection(filters: ReportFilters) {
  const range = {
    gte: new Date(dayValue(filters.start) + "T00:00:00.000Z"),
    lt: new Date(dayValue(filters.end) + "T00:00:00.000Z"),
  };
  const direction = filters.direction ? { direction: filters.direction } : {};
  const titles = { ...direction, dueDate: range };
  const payments = { settledOn: range, account: direction };
  return { titles, payments };
}

export function financeRows(filters: ReportFilters) {
  const { titles, payments } = movementSelection(filters);
  return {
    titles: prisma.storeAccount.findMany({ where: titles, orderBy: [{ dueDate: "asc" }, { id: "asc" }], select: financeAccountSelection }),
    payments: prisma.storeSettlement.findMany({ where: payments, orderBy: [{ settledOn: "desc" }, { id: "desc" }], include: {
      account: { select: { description: true, counterparty: true, direction: true } },
    } }),
  };
}

export async function financeReport(filters: ReportFilters) {
  const { titles, payments } = movementSelection(filters);
  return prisma.$transaction(async tx => {
    const [due, count] = await Promise.all([
      tx.storeAccount.groupBy({ where: { ...titles, canceledAt: null }, by: ["direction"], _sum: { amount: true, settled: true } }),
      tx.storeSettlement.count({ where: payments }),
    ]);
    const paymentDates = Prisma.sql`s."settledOn" >= CAST(${dayValue(filters.start)} AS date) AND s."settledOn" < CAST(${dayValue(filters.end)} AS date)`;
    const direction = filters.direction ? Prisma.sql`AND a.direction::text = ${filters.direction}` : Prisma.empty;
    const timeline = await tx.$queryRaw<{ day: number; income: number; expense: number; count: number }[]>`
      SELECT EXTRACT(DAY FROM s."settledOn")::int AS day, COUNT(*)::float8 AS count,
        COALESCE(SUM(s.amount) FILTER (WHERE a.direction = 'RECEIVABLE'), 0)::float8 AS income,
        COALESCE(SUM(s.amount) FILTER (WHERE a.direction = 'PAYABLE'), 0)::float8 AS expense
      FROM "StoreSettlement" s JOIN "StoreAccount" a ON a.id = s."accountId"
      WHERE s."reversedAt" IS NULL AND ${paymentDates} ${direction} GROUP BY 1 ORDER BY 1
    `;
    const pages = Math.max(1, Math.ceil(count / reportPageSize));
    const page = Math.min(filters.page, pages);
    const rows = await tx.storeSettlement.findMany({
      where: payments, orderBy: [{ settledOn: "desc" }, { id: "desc" }], take: reportPageSize, skip: (page - 1) * reportPageSize,
      include: { account: { select: financeAccountSelection } },
    });
    const days = Math.ceil((Math.min(filters.end.valueOf(), filters.now.valueOf()) - filters.start.valueOf()) / 86_400_000);
    const byDay = new Map(timeline.map(day => [day.day, day]));
    return { count, page, pages, rows, due,
      timeline: Array.from({ length: days }, (_, i) => {
        const point = byDay.get(i + 1);
        return { day: i + 1, counter: point?.expense ?? 0, online: point?.income ?? 0, sales: point?.count ?? 0 };
      }),
      incoming: timeline.reduce((sum, day) => sum + day.income, 0),
      outgoing: timeline.reduce((sum, day) => sum + day.expense, 0),
    };
  }, { isolationLevel: "RepeatableRead" });
}
