import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { getMetricsRange, metricsChartInterval, metricsMonthHistory } from "../src/lib/metrics-period";
import { prisma } from "../src/lib/prisma";
import { loadSitePerformance } from "../src/lib/site-performance";

async function main() {
  const database = new URL(process.env.DATABASE_URL ?? "");
  assert.deepEqual([database.hostname, database.pathname], ["127.0.0.1", "/catalog_preview"]);

  const now = new Date("2044-12-02T16:00:00Z");
  const reportRange = getMetricsRange({ start: "2044-11-30", end: "2044-12-02" }, now);
  assert.equal(reportRange.start.toISOString(), "2044-11-30T03:00:00.000Z");
  assert.equal(reportRange.end.toISOString(), "2044-12-03T03:00:00.000Z");
  assert.equal(getMetricsRange({ mes: "2044-11" }, now).end.toISOString(), "2044-12-01T03:00:00.000Z");
  assert.equal(getMetricsRange({ start: "2044-11-31", end: "2044-12-02" }, now).period, "month");
  assert.equal(metricsMonthHistory(now).start.toISOString(), "2044-01-01T03:00:00.000Z");
  const longRange = getMetricsRange({ period: "90" }, now);
  assert.equal(metricsChartInterval(longRange.start, longRange.end), "month");

  const testKey = "METRICS-" + randomUUID().slice(0, 8);
  const traffic = (eventName: string, pagePath: string, date: string, sessionId: string | null = testKey) => ({
    eventName, pagePath, createdAt: new Date(date), sessionId, eventLabel: testKey,
    eventCategory: eventName === "page_view" ? "traffic" : "navigation",
    deviceType: "desktop",
  });
  const order = (suffix: string, status: "CONFIRMED" | "CANCELED" | "PENDING", created: string, paid: string | null) => ({
    code: testKey + suffix, requestId: testKey + suffix, quoteKey: testKey, status,
    createdAt: new Date(created), paidAt: paid ? new Date(paid) : null,
    fulfillment: "PICKUP" as const, total: 4490, subtotal: 5000, promotion: 0, discount: 0, couponCode: testKey, couponDiscount: 510,
  });

  try {
    await prisma.analyticsEvent.createMany({ data: [
      traffic("page_view", "/", "2044-12-01T02:59:59.999Z"),
      traffic("page_view", "/loja", "2044-12-01T03:00:00.000Z"),
      traffic("page_view", "/loja/carrinho", "2044-12-01T15:00:00Z"),
      traffic("page_view", "/empresas", "2044-12-02T14:00:00Z", null),
      traffic("click_whatsapp", "/", "2044-12-01T09:00:00Z"),
      traffic("click_add_to_cart", "/loja", "2044-12-01T15:00:00Z"),
      traffic("clickOther", "/", "2044-12-01T09:00:00Z"),
      traffic("section_view", "/", "2044-12-01T14:00:00Z"),
      traffic("page_view", "/admin/metricas", "2044-12-02T14:00:00Z", testKey + "-admin"),
      traffic("page_view", "/", "2044-12-03T03:00:00Z", testKey + "-outside"),
    ] });
    await prisma.catalogOrder.createMany({ data: [
      order("-paid", "CONFIRMED", "2044-11-30T13:00:00Z", "2044-12-01T08:00:00Z"),
      order("-canceled", "CANCELED", "2044-12-01T10:00:00Z", "2044-12-01T11:00:00Z"),
      order("-pending", "PENDING", "2044-12-01T20:00:00Z", null),
      order("-earlier", "CONFIRMED", "2044-11-15T14:00:00Z", "2044-12-02T14:00:00Z"),
    ] });

    const monthly = await loadSitePerformance(reportRange, "month", true);
    assert.deepEqual(monthly.total, { visits: 1, views: 4, clicks: 2, whatsapp: 1, sales: { orders: 3, paid: 2, revenue: 8980 } });
    assert.deepEqual(monthly.rows, [
      { date: "2044-11-01", visits: 1, views: 1, clicks: 0, whatsapp: 0, sales: { orders: 1, paid: 0, revenue: 0 } },
      { date: "2044-12-01", visits: 1, views: 3, clicks: 2, whatsapp: 1, sales: { orders: 2, paid: 2, revenue: 8980 } },
    ]);

    const daily = await loadSitePerformance(reportRange, "day", false);
    assert.deepEqual(daily.rows.map(({ date, visits, sales }) => ({ date, visits, sales })), [
      { date: "2044-11-30", visits: 1, sales: null },
      { date: "2044-12-01", visits: 1, sales: null },
      { date: "2044-12-02", visits: 0, sales: null },
    ]);
    assert.equal(daily.total.sales, null);
    console.log("Métricas: virada de mês, sessões, cliques, pagamentos, cancelamentos e acesso a vendas conferidos.");
  } finally {
    await prisma.analyticsEvent.deleteMany({ where: { eventLabel: testKey } });
    await prisma.catalogOrder.deleteMany({ where: { quoteKey: testKey } });
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
