import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { shopToday } from "@/lib/store-finance";

export const itemSalesPath = "/admin/operacao/relatorios/por-item";
export const itemPageSize = 40;

export const itemChannels = { balcao: "Balcão", interno: "Pedido interno", online: "Loja online" } as const;
export const itemStatuses = {
  concluida: { label: "Venda concluída", tone: "emerald" },
  devolvida: { label: "Devolvida", tone: "rose" },
  reservada: { label: "Estoque reservado", tone: "sky" },
  cancelada: { label: "Cancelado", tone: "rose" },
  pendente: { label: "Aguardando confirmação", tone: "amber" },
  a_receber: { label: "Aguardando pagamento", tone: "amber" },
} as const;

export function itemSalesFilters(query: Record<string, unknown>, now = new Date()) {
  const today = shopToday(now);
  const text = (value: unknown) => typeof value === "string" ? value.trim().slice(0, 120) : "";
  const date = (value: unknown, fallback: string) => z.iso.date().safeParse(value).data ?? fallback;
  const de = date(query.de, today.slice(0, 7) + "-01");
  const ate = date(query.ate, today);
  return {
    de, ate, produto: text(query.produto), cliente: text(query.cliente), codigo: text(query.codigo), operador: text(query.operador),
    canal: z.enum(Object.keys(itemChannels) as (keyof typeof itemChannels)[]).safeParse(query.canal).data ?? "",
    situacao: z.enum(Object.keys(itemStatuses) as (keyof typeof itemStatuses)[]).safeParse(query.situacao).data ?? "",
  };
}

type ItemFilters = ReturnType<typeof itemSalesFilters>;

type ItemSale = {
  id: string; document: string; at: Date; reference: string; saleReference: string | null;
  customer: string | null; operator: string | null; channel: keyof typeof itemChannels;
  status: keyof typeof itemStatuses; product: string; code: string; quantity: number; price: number; amount: number;
};

export async function storeItemSales(filters: ItemFilters, page?: number) {
  if (filters.de > filters.ate) return [];
  const start = new Date(filters.de + "T00:00:00-03:00");
  const end = new Date(filters.ate + "T00:00:00-03:00");
  end.setUTCDate(end.getUTCDate() + 1);
  const dates = (column: Prisma.Sql) => Prisma.sql`${column} >= ${start} AND ${column} < ${end}`;
  const number = (prefix: string, field: Prisma.Sql) =>
    Prisma.sql`${prefix} || LPAD(${field}::text, GREATEST(6, LENGTH(${field}::text)), '0')`;
  const saleRef = number("B-", Prisma.sql`s.number`);
  const orderRef = number("PV-", Prisma.sql`q.number`);
  return prisma.$queryRaw<ItemSale[]>`
    WITH items AS (
      SELECT l.id, CASE WHEN q."reservedAt" IS NULL THEN s.id ELSE q.id END AS document, s."createdAt" AS at,
        CASE WHEN q."reservedAt" IS NULL THEN ${saleRef} ELSE ${orderRef} END AS reference, ${saleRef} AS "saleReference",
        COALESCE(s."customerName", q.customer) AS customer, s."soldBy" AS operator,
        CASE WHEN q."reservedAt" IS NULL THEN 'balcao' ELSE 'interno' END AS channel,
        CASE WHEN s."returnedAt" IS NULL THEN 'concluida' ELSE 'devolvida' END AS status,
        l.name AS product, l.code, l.quantity, l."unitPrice" AS price, (l.quantity::bigint * l."unitPrice")::float8 AS amount
      FROM "StoreSale" s JOIN "StoreSaleLine" l ON l."saleId" = s.id LEFT JOIN "StoreQuote" q ON q.id = s."quoteId"
      WHERE ${dates(Prisma.sql`s."createdAt"`)}
      UNION ALL
      SELECT l.id, q.id, q."reservedAt", ${orderRef}, NULL, q.customer, q."createdBy", 'interno',
        CASE WHEN q."canceledAt" IS NULL THEN 'reservada' ELSE 'cancelada' END,
        l.name, l.code, l.quantity, l."unitPrice", (l.quantity::bigint * l."unitPrice")::float8
      FROM "StoreQuote" q JOIN "StoreQuoteLine" l ON l."quoteId" = q.id
      WHERE ${dates(Prisma.sql`q."reservedAt"`)} AND NOT EXISTS (SELECT 1 FROM "StoreSale" s WHERE s."quoteId" = q.id)
      UNION ALL
      SELECT l.id, o.id, COALESCE(o."paidAt", o."createdAt"), o.code, NULL,
        COALESCE(o."repeatDetails" #>> '{company,name}', o."repeatDetails" ->> 'name'),
        (SELECT m.operator FROM "StoreStockMovement" m WHERE m."onlineOrderId" = o.id AND m.kind = 'ONLINE_SALE'
          ORDER BY m."createdAt", m.id LIMIT 1),
        'online', CASE WHEN o.status = 'CANCELED' THEN 'cancelada' WHEN o.status = 'PENDING' THEN 'pendente'
          WHEN o."paidAt" IS NULL THEN 'a_receber' ELSE 'concluida' END,
        l.name, l.code, l.quantity, l."unitPrice", (l.quantity::bigint * (l."unitPrice" - l.promotion - l.discount))::float8
      FROM "CatalogOrder" o JOIN "CatalogOrderLine" l ON l."orderId" = o.id
      WHERE (o."paidAt" IS NOT NULL AND ${dates(Prisma.sql`o."paidAt"`)})
        OR (o."paidAt" IS NULL AND ${dates(Prisma.sql`o."createdAt"`)})
    )
    SELECT * FROM items
    WHERE (${filters.produto} = '' OR strpos(lower(product), lower(${filters.produto})) > 0
        OR strpos(lower(code), lower(${filters.produto})) > 0)
      AND (${filters.cliente} = '' OR strpos(lower(customer), lower(${filters.cliente})) > 0)
      AND (${filters.codigo} = '' OR strpos(lower(reference), lower(${filters.codigo})) > 0
        OR strpos(lower("saleReference"), lower(${filters.codigo})) > 0)
      AND (${filters.operador} = '' OR strpos(lower(operator), lower(${filters.operador})) > 0)
      AND (${filters.canal} = '' OR channel = ${filters.canal})
      AND (${filters.situacao} = '' OR status = ${filters.situacao})
    ORDER BY at DESC, channel, id DESC
    ${page === undefined ? Prisma.empty : Prisma.sql`LIMIT ${itemPageSize + 1} OFFSET ${(page - 1) * itemPageSize}`}
  `;
}
