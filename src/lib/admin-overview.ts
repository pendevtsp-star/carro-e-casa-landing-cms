import { promotionDateInput } from "@/lib/catalog-promotions";
import { prisma } from "@/lib/prisma";

const day = 86_400_000;
export type DailyCount = { date: string; count: number };

export function overviewPeriod(now = new Date()) {
  const today = new Date(promotionDateInput(now).slice(0, 10) + "T00:00:00-03:00");
  const start = new Date(today.getTime() - 13 * day);
  const dates = Array.from({ length: 14 }, (_, index) => new Date(start.getTime() + index * day).toISOString().slice(0, 10));
  return { start, now, dates };
}

export function completeOverviewDays(dates: string[], totals: DailyCount[]) {
  const counts = new Map(totals.map(({ date, count }) => [date, count]));
  return dates.map(date => ({ date, count: counts.get(date) ?? 0 }));
}

export async function orderOverview(period: ReturnType<typeof overviewPeriod>) {
  const [daily, queue, paid] = await Promise.all([
    prisma.$queryRaw<DailyCount[]>`
      SELECT to_char("createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'America/Maceio', 'YYYY-MM-DD') AS date,
             COUNT(*)::integer AS count
      FROM "CatalogOrder"
      WHERE "createdAt" >= ${period.start} AND "createdAt" <= ${period.now}
      GROUP BY 1
    `,
    prisma.catalogOrder.groupBy({
      by: ["status", "progress"],
      where: { OR: [{ status: "PENDING" }, { status: "CONFIRMED", progress: { not: "COMPLETED" } }] },
      _count: { _all: true },
    }),
    prisma.catalogOrder.aggregate({
      where: { status: "CONFIRMED", paidAt: { gte: period.start, lte: period.now } },
      _sum: { total: true },
    }),
  ]);
  return { daily: completeOverviewDays(period.dates, daily), queue, paid: paid._sum.total ?? 0 };
}

export async function siteOverview(period: ReturnType<typeof overviewPeriod>) {
  const daily = await prisma.$queryRaw<DailyCount[]>`
    SELECT to_char("createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'America/Maceio', 'YYYY-MM-DD') AS date,
           COUNT(*)::integer AS count
    FROM "AnalyticsEvent"
    WHERE "eventName" = 'page_view' AND "createdAt" >= ${period.start} AND "createdAt" <= ${period.now}
      AND "pagePath" NOT IN ('/loja', '/catalogo') AND "pagePath" NOT LIKE '/loja/%' AND "pagePath" NOT LIKE '/catalogo/%'
    GROUP BY 1
  `;
  return completeOverviewDays(period.dates, daily);
}
