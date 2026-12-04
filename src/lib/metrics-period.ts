import { promotionDateInput, storeMonthStart } from "@/lib/catalog-promotions";

const day = 86_400_000;
const monthKeyPattern = /^\d{4}-(0[1-9]|1[0-2])$/;
const dateKeyPattern = /^\d{4}-\d{2}-\d{2}$/;

export type MetricsInterval = "day" | "month";
type PeriodInput = { period?: string | null; mes?: string | null; start?: string | null; end?: string | null };

export function metricDateKey(date: Date) {
  return promotionDateInput(date).slice(0, 10);
}

function parseDateKey(value?: string | null) {
  if (!value || !dateKeyPattern.test(value)) return null;
  const parsed = new Date(value + "T00:00:00-03:00");
  return Number.isFinite(parsed.getTime()) && metricDateKey(parsed) === value ? parsed : null;
}

function shiftMonth(date: Date, months: number) {
  const shifted = new Date(date);
  shifted.setUTCMonth(shifted.getUTCMonth() + months);
  return shifted;
}

export function getMetricsRange(params: PeriodInput, now = new Date()) {
  const today = parseDateKey(metricDateKey(now))!;
  const tomorrow = new Date(today.getTime() + day);
  const thisMonth = storeMonthStart(now);
  const requestedMonth = typeof params.mes === "string" && monthKeyPattern.test(params.mes) ? params.mes : null;
  const month = requestedMonth ? parseDateKey(requestedMonth + "-01") : null;
  if (month && month <= thisMonth) {
    return { start: month, end: month.getTime() === thisMonth.getTime() ? tomorrow : shiftMonth(month, 1), period: "month", month: requestedMonth };
  }

  const start = parseDateKey(params.start);
  const end = parseDateKey(params.end);
  if (start && end && start <= end) return { start, end: new Date(end.getTime() + day), period: "custom", month: null };

  if (params.period === "today") return { start: today, end: tomorrow, period: "today", month: null };
  const days = params.period === "7" ? 7 : params.period === "30" ? 30 : params.period === "90" ? 90 : null;
  if (days !== null) {
    return { start: new Date(tomorrow.getTime() - days * day), end: tomorrow, period: String(days), month: null };
  }
  return { start: thisMonth, end: tomorrow, period: "month", month: null };
}

export function metricsMonthHistory(now = new Date()) {
  return { start: shiftMonth(storeMonthStart(now), -11), end: getMetricsRange({}, now).end };
}

export function metricsBucketDates(start: Date, end: Date, interval: MetricsInterval) {
  const dates: string[] = [];
  let cursor = interval === "month" ? storeMonthStart(start) : start;
  while (cursor < end) {
    dates.push(metricDateKey(cursor));
    cursor = interval === "month" ? shiftMonth(cursor, 1) : new Date(cursor.getTime() + day);
  }
  return dates;
}

export function metricsChartInterval(start: Date, end: Date): MetricsInterval {
  return end.getTime() - start.getTime() <= 45 * day ? "day" : "month";
}
