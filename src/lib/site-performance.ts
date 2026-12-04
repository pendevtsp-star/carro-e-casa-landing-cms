import { metricsBucketDates, type MetricsInterval } from "@/lib/metrics-period";
import { prisma } from "@/lib/prisma";

type TrafficCounts = { visits: number; views: number; clicks: number; whatsapp: number };
type SalesCounts = { orders: number; paid: number; revenue: number };
type TrafficBucket = TrafficCounts & { bucket: string | null };
type SalesBucket = SalesCounts & { bucket: string | null };

export type SitePerformancePoint = TrafficCounts & { sales: SalesCounts | null };
export type SitePerformanceRow = SitePerformancePoint & { date: string };

const emptyTraffic: TrafficCounts = { visits: 0, views: 0, clicks: 0, whatsapp: 0 };
const emptySales: SalesCounts = { orders: 0, paid: 0, revenue: 0 };

export async function loadSitePerformance({ start, end }: { start: Date; end: Date }, interval: MetricsInterval, includeSales: boolean) {
  const [traffic, sales] = await Promise.all([
    prisma.$queryRaw<TrafficBucket[]>`
      WITH activity AS (
        SELECT to_char(date_trunc(${interval}::text, "createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'America/Maceio'), 'YYYY-MM-DD') AS bucket,
               "eventName", "sessionId"
        FROM "AnalyticsEvent"
        WHERE "createdAt" >= ${start} AND "createdAt" < ${end}
          AND ("eventName" = 'page_view' OR left("eventName", 6) = 'click_')
          AND "pagePath" NOT IN ('/admin', '/api') AND "pagePath" NOT LIKE '/admin/%' AND "pagePath" NOT LIKE '/api/%'
      )
      SELECT bucket,
             (COUNT(DISTINCT NULLIF("sessionId", '')) FILTER (WHERE "eventName" = 'page_view'))::integer AS visits,
             (COUNT(*) FILTER (WHERE "eventName" = 'page_view'))::integer AS views,
             (COUNT(*) FILTER (WHERE left("eventName", 6) = 'click_'))::integer AS clicks,
             (COUNT(*) FILTER (WHERE "eventName" = 'click_whatsapp'))::integer AS whatsapp
      FROM activity GROUP BY GROUPING SETS ((bucket), ())
    `,
    includeSales ? prisma.$queryRaw<SalesBucket[]>`
      WITH order_activity AS (
        SELECT "createdAt" AS activity_at, 1 AS orders, 0 AS paid, 0 AS revenue
        FROM "CatalogOrder" WHERE "createdAt" >= ${start} AND "createdAt" < ${end}
        UNION ALL
        SELECT "paidAt", 0, 1, "total"
        FROM "CatalogOrder" WHERE status = 'CONFIRMED' AND "paidAt" >= ${start} AND "paidAt" < ${end}
      ), buckets AS (
        SELECT to_char(date_trunc(${interval}::text, activity_at AT TIME ZONE 'UTC' AT TIME ZONE 'America/Maceio'), 'YYYY-MM-DD') AS bucket,
               orders, paid, revenue
        FROM order_activity
      )
      SELECT bucket, COALESCE(SUM(orders), 0)::integer AS orders, COALESCE(SUM(paid), 0)::integer AS paid,
             COALESCE(SUM(revenue), 0)::double precision AS revenue
      FROM buckets GROUP BY GROUPING SETS ((bucket), ())
    ` : [],
  ]);
  const trafficByDate = new Map(traffic.map(({ bucket, ...counts }) => [bucket, counts]));
  const salesByDate = new Map(sales.map(({ bucket, ...counts }) => [bucket, counts]));
  const point = (date: string | null): SitePerformancePoint => ({
    ...(trafficByDate.get(date) ?? emptyTraffic),
    sales: includeSales ? (salesByDate.get(date) ?? emptySales) : null,
  });
  return {
    total: point(null),
    rows: metricsBucketDates(start, end, interval).map(date => ({ date, ...point(date) })),
  };
}
