"use client";

import { CalendarDays, ChevronDown, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { adminAction, adminPanel } from "@/components/admin/admin-controls";
import { money } from "@/lib/catalog";
import type { MetricsInterval } from "@/lib/metrics-period";
import type { SitePerformancePoint, SitePerformanceRow } from "@/lib/site-performance";
import { cn } from "@/lib/utils";

const number = new Intl.NumberFormat("pt-BR");
const dayLabel = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", day: "2-digit", month: "short" });
const monthLabel = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", month: "long", year: "numeric" });
const monthTick = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", month: "short" });
const series = [
  { key: "visits", label: "Visitas", color: "bg-brand", value: (row: SitePerformancePoint) => row.visits },
  { key: "views", label: "Páginas vistas", color: "bg-amber-700", value: (row: SitePerformancePoint) => row.views },
  { key: "clicks", label: "Cliques", color: "bg-sky-700", value: (row: SitePerformancePoint) => row.clicks },
  { key: "paid", label: "Vendas pagas", color: "bg-emerald-700", value: (row: SitePerformancePoint) => row.sales?.paid ?? 0 },
] as const;

function periodLabel(date: string, interval: MetricsInterval) {
  const value = new Date(date + "T12:00:00Z");
  return interval === "month" ? monthLabel.format(value) : dayLabel.format(value);
}

export function SitePerformanceChart({ id, title, description, rows, interval, browseMonths = false }: {
  id: string;
  title: string;
  description: string;
  rows: SitePerformanceRow[];
  interval: MetricsInterval;
  browseMonths?: boolean;
}) {
  const [metric, setMetric] = useState<(typeof series)[number]["key"]>("visits");
  const [selection, setSelection] = useState<string>();
  const active = series.find(item => item.key === metric) ?? series[0];
  const includesSales = rows.some(row => row.sales !== null);
  const selected = rows.find(row => row.date === selection) ?? rows.at(-1);
  const values = rows.map(row => active.value(row));
  const largest = values.reduce((maximum, value) => Math.max(maximum, value), 0);
  const step = Math.max(1, Math.ceil(largest / 4));
  const tickEvery = Math.max(1, Math.ceil(rows.length / 12));
  const gridColumns = { gridTemplateColumns: `repeat(${rows.length}, minmax(0, 1fr))` };

  return (
    <section id={id} aria-labelledby={id + "-title"} className={cn(adminPanel, "scroll-mt-24 grid-cols-1")}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id={id + "-title"} className="flex items-center gap-2 text-balance text-xl font-bold">
            <CalendarDays className="size-5 shrink-0 text-amber-800" aria-hidden /> {title}
          </h2>
          <p className="mt-1 text-pretty text-sm text-stone-700">{description}</p>
        </div>
        <div role="group" aria-label={"Indicador do gráfico " + title} className="flex flex-wrap gap-1 rounded-xl bg-stone-100 p-1">
          {series.filter(item => includesSales || item.key !== "paid").map(item => (
            <button key={item.key} type="button" aria-pressed={metric === item.key} onClick={() => setMetric(item.key)}
              className={cn("inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 hover:bg-white",
                metric === item.key && "bg-white shadow-sm ring-1 ring-stone-200")}>
              <span className={cn("size-2.5 shrink-0 rounded-full", item.color)} aria-hidden />{item.label}
            </button>
          ))}
        </div>
      </div>
      {selected && (
        <>
          <div className="min-w-0 overflow-x-auto px-1 pb-2">
            <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 gap-y-1.5" style={{ minWidth: Math.max(250, rows.length * 15) }}>
              <div aria-hidden className="-my-1.5 flex flex-col items-end justify-between text-xs tabular-nums text-stone-600">
                {[4, 3, 2, 1, 0].map(tick => <span key={tick}>{number.format(tick * step)}</span>)}
              </div>
              <div className="relative grid h-36 items-end gap-0.5 sm:h-40 sm:gap-1.5" style={gridColumns}>
                <div aria-hidden className="pointer-events-none absolute inset-0 flex flex-col justify-between">
                  {[4, 3, 2, 1, 0].map(tick => <span key={tick} className="border-t border-stone-200" />)}
                </div>
                {rows.map((row, index) => {
                  const label = periodLabel(row.date, interval) + " · " + number.format(values[index]) + " · " + active.label;
                  return (
                    <button key={row.date} type="button" aria-label={label} title={label} aria-pressed={selected.date === row.date}
                      onClick={() => setSelection(row.date)}
                      className={cn("relative flex h-full min-w-0 items-end rounded-t-md px-0.5 hover:bg-stone-100 focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-2",
                        selected.date === row.date && "bg-brand/15 ring-1 ring-inset ring-brand/75")}>
                      {values[index] > 0 && <span aria-hidden className={cn("mx-auto w-full max-w-9 rounded-t-sm", active.color)}
                        style={{ height: values[index] / (step * 4) * 100 + "%" }} />}
                    </button>
                  );
                })}
              </div>
              <div className="col-start-2 grid gap-0.5 text-center text-xs text-stone-600 tabular-nums sm:gap-1.5" style={gridColumns} aria-hidden>
                {rows.map((row, index) => (
                  <span key={row.date} className="min-w-0 whitespace-nowrap">
                    {index % tickEvery === 0 ? (interval === "month" ? monthTick.format(new Date(row.date + "T12:00:00Z")).replace(".", "") : row.date.slice(-2)) : ""}
                  </span>
                ))}
              </div>
            </div>
          </div>
          {largest === 0 && <p className="text-sm text-stone-600">Nenhum registro deste indicador no período.</p>}
          <div className="grid gap-3 rounded-xl border border-line bg-background p-3 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-bold">{periodLabel(selected.date, interval)}</h3>
              {browseMonths && <Link className={adminAction} href={`/admin/metricas?mes=${selected.date.slice(0, 7)}#evolucao-periodo`}>
                Ver dias deste mês <ChevronRight className="size-4" aria-hidden />
              </Link>}
            </div>
            <dl aria-live="polite" className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm tabular-nums sm:grid-cols-4 xl:grid-cols-7">
              {[
                ["Visitas", number.format(selected.visits)],
                ["Páginas vistas", number.format(selected.views)],
                ["Cliques", number.format(selected.clicks)],
                ["Cliques no WhatsApp", number.format(selected.whatsapp)],
                ...(selected.sales ? [
                  ["Pedidos gerados", number.format(selected.sales.orders)],
                  ["Vendas pagas", number.format(selected.sales.paid)],
                  ["Valor recebido", money(selected.sales.revenue)],
                ] : []),
              ].map(([label, value]) => <div key={label}><dt className="text-xs text-stone-700">{label}</dt><dd className="mt-0.5 font-bold">{value}</dd></div>)}
            </dl>
          </div>
          <details className="group min-w-0">
            <summary className={adminAction + " cursor-pointer list-none [&::-webkit-details-marker]:hidden"}>
              {interval === "month" ? "Ver números por mês" : "Ver números por dia"}
              <ChevronDown className="size-4 group-open:rotate-180" aria-hidden />
            </summary>
            <div className="mt-3 max-w-full overflow-x-auto">
              <table className="w-full whitespace-nowrap text-left text-sm tabular-nums">
                <caption className="sr-only">{title}</caption>
                <thead className="border-b border-line bg-background text-stone-700">
                  <tr>
                    {["Período", "Visitas", "Páginas vistas", "Cliques", "WhatsApp", ...(includesSales ? ["Pedidos gerados", "Vendas pagas", "Valor recebido"] : [])]
                      .map(label => <th key={label} scope="col" className="p-2">{label}</th>)}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {rows.map(row => (
                    <tr key={row.date}>
                      <th scope="row" className="p-2 font-semibold">{periodLabel(row.date, interval)}</th>
                      {[row.visits, row.views, row.clicks, row.whatsapp, ...(row.sales ? [row.sales.orders, row.sales.paid] : [])]
                        .map((value, index) => <td key={index} className="p-2">{number.format(value)}</td>)}
                      {row.sales && <td className="p-2">{money(row.sales.revenue)}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
    </section>
  );
}
