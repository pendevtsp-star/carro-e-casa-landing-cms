import { Prisma } from "@/generated/prisma/client";
import type { HealthFilters } from "@/lib/store-health";

export const reportPayments = {
  CASH: "Dinheiro", PIX: "Pix", DEBIT: "Débito", CREDIT: "Crédito", OTHER: "Sem forma registrada",
} as const;
export type ReportPayment = keyof typeof reportPayments;

export function recognizedSales(filters: Pick<HealthFilters, "channel" | "start" | "end">, payment?: ReportPayment) {
  const range = (column: Prisma.Sql) => Prisma.sql`${column} >= ${filters.start} AND ${column} < ${filters.end}`;
  const select = Prisma.sql`
    SELECT id, 'B-' || LPAD(number::text, GREATEST(6, LENGTH(number::text)), '0') AS code,
      "createdAt" AS at, total, discount::bigint, "deliveryFee" AS fee, installments, payment::text AS payment, 'balcao' AS channel
    FROM "StoreSale" WHERE ${filters.channel !== "online"} AND "returnedAt" IS NULL AND ${range(Prisma.sql`"createdAt"`)}
    UNION ALL
    SELECT id, code, "paidAt", total, discount::bigint + promotion + "couponDiscount", COALESCE(fee, 0), installments,
      CASE WHEN payment IN ('CARD', 'CARD_INSTALLMENTS', 'CREDIT') THEN 'CREDIT' ELSE COALESCE(payment::text, 'OTHER') END, 'online'
    FROM "CatalogOrder" WHERE ${filters.channel !== "balcao"} AND status = 'CONFIRMED' AND total IS NOT NULL AND ${range(Prisma.sql`"paidAt"`)}
  `;
  return payment ? Prisma.sql`SELECT * FROM (${select}) AS channel_sales WHERE payment = ${payment}` : select;
}
