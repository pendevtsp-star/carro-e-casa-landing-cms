import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

export const healthPath = "/admin/operacao/saude";
export const shopZone = "America/Maceio";

export function healthFilters(input: Record<string, unknown>, now = new Date()) {
  const current = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", timeZone: shopZone }).format(now);
  const month = typeof input.mes === "string" && /^20\d\d-(0[1-9]|1[0-2])$/.test(input.mes) && input.mes <= current ? input.mes : current;
  const [year, monthNumber] = month.split("-").map(Number);
  const channel = input.canal === "balcao" || input.canal === "online" ? input.canal : "todos";
  const category = typeof input.categoria === "string" ? input.categoria.trim().slice(0, 120) : "";
  const limit = typeof input.saldo === "string" && /^\d{1,3}$/.test(input.saldo) ? Number(input.saldo) : 5;
  const days = input.dias === "30" || input.dias === "90" || input.dias === "180" ? Number(input.dias) : 60;
  const start = new Date(Date.UTC(year, monthNumber - 1, 1, 3));
  const end = new Date(Date.UTC(year, monthNumber, 1, 3));
  return { current, month, channel, category, limit, days, start, end, now };
}

export type HealthFilters = ReturnType<typeof healthFilters>;
export type HealthDay = { day: number; counter: number; online: number; sales: number };
export type HealthProduct = { id: string; code: string; name: string; category: string; quantity: number; amount: number };
type HealthStock = { id: string; code: string; name: string; category: string; stock: number; last: Date | null };

export async function storeHealth(filters: HealthFilters) {
  const range = (column: Prisma.Sql) => Prisma.sql`${column} >= ${filters.start} AND ${column} < ${filters.end}`;
  const category = filters.category ? Prisma.sql`AND p.category = ${filters.category}` : Prisma.empty;
  const counter = filters.channel !== "online", online = filters.channel !== "balcao";
  const sales = Prisma.sql`
    SELECT id, "createdAt" AS at, total, 'balcao' AS channel FROM "StoreSale"
      WHERE ${counter} AND "returnedAt" IS NULL AND ${range(Prisma.sql`"createdAt"`)}
    UNION ALL
    SELECT id, "paidAt", total, 'online' FROM "CatalogOrder"
      WHERE ${online} AND status = 'CONFIRMED' AND total IS NOT NULL AND ${range(Prisma.sql`"paidAt"`)}
  `;
  const [points, products, stock] = await prisma.$transaction([
    prisma.$queryRaw<HealthDay[]>`
      WITH sales AS (${sales})
      SELECT EXTRACT(DAY FROM (at - INTERVAL '3 hours'))::int AS day, COUNT(*)::float8 AS sales,
        COALESCE(SUM(total) FILTER (WHERE channel = 'balcao'), 0)::float8 AS counter,
        COALESCE(SUM(total) FILTER (WHERE channel = 'online'), 0)::float8 AS online
      FROM sales GROUP BY 1 ORDER BY 1
    `,
    prisma.$queryRaw<HealthProduct[]>`
      WITH sales AS (${sales}), lines AS (
        SELECT l."productId", l.quantity, l.quantity::bigint * l."unitPrice" AS amount
        FROM "StoreSaleLine" l JOIN sales s ON s.id = l."saleId" AND s.channel = 'balcao'
        UNION ALL
        SELECT l."productId", l.quantity, l.quantity::bigint * (l."unitPrice" - l.promotion - l.discount) AS amount
        FROM "CatalogOrderLine" l JOIN sales s ON s.id = l."orderId" AND s.channel = 'online'
      ), items AS (
        SELECT "productId", SUM(quantity)::float8 AS quantity, SUM(amount)::float8 AS amount FROM lines GROUP BY 1
      )
      SELECT p.id, p.code, p.name, p.category, COALESCE(items.quantity, 0)::float8 AS quantity,
        COALESCE(items.amount, 0)::float8 AS amount
      FROM "CatalogProduct" p LEFT JOIN items ON items."productId" = p.id
      WHERE (p."archivedAt" IS NULL OR items.quantity > 0) ${category}
      ORDER BY quantity DESC, p.name, p.id
    `,
    prisma.$queryRaw<HealthStock[]>`
      SELECT p.id, p.code, p.name, p.category, p."physicalStock" AS stock, movement.last
      FROM "CatalogProduct" p LEFT JOIN LATERAL (
        SELECT m."createdAt" AS last FROM "StoreStockMovement" m WHERE m."productId" = p.id
        ORDER BY m."createdAt" DESC LIMIT 1
      ) movement ON true
      WHERE p."archivedAt" IS NULL AND NOT p."isKit" AND p."physicalStock" IS NOT NULL ${category}
      ORDER BY stock, p.name, p.id
    `,
  ], { isolationLevel: "RepeatableRead" });
  const elapsed = Math.ceil((Math.min(filters.end.valueOf(), filters.now.valueOf()) - filters.start.valueOf()) / 86_400_000);
  const byDay = new Map(points.map(point => [point.day, point]));
  const timeline = Array.from({ length: Math.max(0, elapsed) }, (_, i) =>
    byDay.get(i + 1) ?? { day: i + 1, counter: 0, online: 0, sales: 0 });
  const total = points.reduce((sum, point) => sum + point.counter + point.online, 0);
  const salesCount = points.reduce((sum, point) => sum + point.sales, 0);
  const low = stock.filter(item => item.stock <= filters.limit);
  const idle = stock.filter(item => item.stock > 0 && item.last && filters.now.valueOf() - item.last.valueOf() >= filters.days * 86_400_000)
    .sort((a, b) => a.last!.valueOf() - b.last!.valueOf());
  return { timeline, products, total, salesCount, low, idle, untracked: stock.filter(item => item.stock > 0 && !item.last) };
}
