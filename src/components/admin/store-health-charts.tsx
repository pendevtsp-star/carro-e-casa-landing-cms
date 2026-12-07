"use client";

import { useState } from "react";
import { Activity, ArrowDownRight, ArrowUpRight, ChartNoAxesCombined } from "lucide-react";
import { adminPanel } from "@/components/admin/admin-controls";
import { AdminSectionTitle } from "@/components/admin/admin-visual";
import { money } from "@/lib/catalog";
import type { HealthDay, HealthProduct } from "@/lib/store-health";

export function StoreSalesChart({ timeline, month, financial = false }: { timeline: HealthDay[]; month: string; financial?: boolean }) {
  const [selected, setSelected] = useState<number | null>(null);
  const point = timeline.find(item => item.day === selected) ?? [...timeline].reverse().find(item => item.sales > 0) ?? timeline.at(-1);
  const scale = Math.max(1, ...timeline.map(item => item.counter + item.online));
  const labels = financial ? ["Pagamentos", "Recebimentos", "baixa", "baixas"] : ["Balcão", "Online", "venda", "vendas"];
  return <section className={adminPanel + " overflow-hidden"}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <AdminSectionTitle tone="indigo" icon={Activity}>{financial ? "Baixas por dia" : "Vendas por dia"}</AdminSectionTitle>
      <div className="flex flex-wrap gap-3 text-sm text-stone-700">
        <span className="flex items-center gap-1.5"><i className="size-2.5 rounded-full bg-indigo-600" /> {labels[0]}</span>
        <span className="flex items-center gap-1.5"><i className="size-2.5 rounded-full bg-emerald-600" /> {labels[1]}</span>
      </div>
    </div>
    {!timeline.some(day => day.sales > 0) && <p className="text-sm text-stone-700">{financial ? "Nenhuma baixa registrada neste recorte." : "Nenhuma venda registrada neste período e canal."}</p>}
    {point && <div className="grid grid-cols-2 gap-2 rounded-xl border border-indigo-100 bg-indigo-50 p-3 text-sm sm:grid-cols-4">
      <div><p className="text-indigo-800">Dia {String(point.day).padStart(2, "0")}/{month.slice(5)}</p><strong className="text-lg text-indigo-950">{point.sales} {labels[point.sales === 1 ? 2 : 3]}</strong></div>
      <div><p className="text-indigo-800">{financial ? "Diferença" : "Total"}</p><strong>{money(financial ? point.online - point.counter : point.counter + point.online)}</strong></div>
      <div><p className="text-indigo-800">{labels[0]}</p><strong>{money(point.counter)}</strong></div>
      <div><p className="text-emerald-800">{labels[1]}</p><strong>{money(point.online)}</strong></div>
    </div>}
    <div className="overflow-x-auto pb-2">
      <div className="flex h-42 items-stretch gap-1 rounded-lg border-b border-stone-200 px-1 sm:h-52">
        {timeline.map(day => {
          const active = point?.day === day.day;
          return <button type="button" key={day.day} aria-pressed={active}
            aria-label={"Dia " + day.day + ", " + day.sales + " " + labels[day.sales === 1 ? 2 : 3] + ", " + money(day.counter + day.online)}
            className={"grid min-w-6 flex-1 grid-rows-[1fr_auto] gap-1 rounded-lg px-0.5 pt-1 text-xs focus-visible:outline-2 focus-visible:-outline-offset-2 " + (active ? "bg-indigo-100 text-indigo-900" : "text-stone-600 hover:bg-indigo-50")}
            onClick={() => setSelected(day.day)} onFocus={() => setSelected(day.day)} onMouseEnter={() => setSelected(day.day)}>
            <span className="flex h-full flex-col justify-end" aria-hidden>
              <span className="block w-full rounded-t-sm bg-emerald-600" style={{ height: day.online / scale * 100 + "%" }} />
              <span className="block w-full rounded-t-sm bg-indigo-600" style={{ height: day.counter / scale * 100 + "%" }} />
              {!day.online && !day.counter && <span className="h-0.5 rounded-t-sm bg-stone-300" />}
            </span>
            <span aria-hidden className="pb-1 leading-5">{day.day}</span>
          </button>;
        })}
      </div>
    </div>
  </section>;
}

export function StoreProductRankings({ items, limit = 8 }: { items: HealthProduct[]; limit?: number }) {
  const [metric, setMetric] = useState<"quantity" | "amount">("quantity");
  const sold = items.filter(item => item.quantity > 0).sort((a, b) => b[metric] - a[metric] || a.name.localeCompare(b.name, "pt-BR"));
  const scale = Math.max(1, sold[0]?.[metric] ?? 0);
  const top = Math.min(limit, Math.ceil(sold.length / 2));
  const format = (value: number) => metric === "amount" ? money(value) : value + " un.";
  const panel = (best: boolean) => {
    const title = best ? "Mais vendidos" : "Menos vendidos";
    const list = best ? sold.slice(0, top) : sold.slice(Math.max(top, sold.length - limit)).reverse();
    return <section className={adminPanel} aria-label={title}>
      <AdminSectionTitle icon={best ? ArrowUpRight : ArrowDownRight} tone={best ? "emerald" : "amber"}>{title}</AdminSectionTitle>
      {!list.length && <p className="text-sm text-stone-700">{sold.length ? "Ainda não há outros itens vendidos para comparar." : "Nenhum item vendido no recorte selecionado."}</p>}
      <ol className="grid gap-2">{list.map(item => <li key={item.id} className="grid gap-1 rounded-lg p-2 hover:bg-stone-50">
        <div className="flex items-start justify-between gap-3 text-sm"><span className="break-words">{item.name}</span><strong className="shrink-0">{format(item[metric])}</strong></div>
        <div className="h-2 overflow-hidden rounded-full bg-stone-100" aria-hidden>
          <div style={{ width: Math.max(1, item[metric] / scale * 100) + "%" }} className={best ? "h-full rounded-full bg-emerald-600" : "h-full rounded-full bg-amber-600"} />
        </div>
      </li>)}</ol>
    </section>;
  };
  return <section className="grid gap-3" aria-labelledby="ranking-vendas">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <AdminSectionTitle id="ranking-vendas" icon={ChartNoAxesCombined} tone="indigo">Ranking de produtos</AdminSectionTitle>
      <div className="flex gap-1 rounded-lg border border-indigo-200 bg-indigo-50 p-1" role="group" aria-label="Ordenar ranking">
        {(["quantity", "amount"] as const).map(key => <button type="button" key={key} aria-pressed={metric === key} onClick={() => setMetric(key)}
          className={"min-h-9 rounded-md px-3 text-sm font-semibold " + (metric === key ? "bg-indigo-700 text-white" : "text-indigo-950 hover:bg-indigo-100")}>{key === "quantity" ? "Unidades" : "Valor dos itens"}</button>)}
      </div>
    </div>
    <div className="grid gap-3 xl:grid-cols-2">{panel(true)}{panel(false)}</div>
    <p className="text-xs text-stone-700">O valor dos itens considera preços e descontos por produto. Frete, cupons e descontos no total da venda entram no gráfico de vendas por dia.</p>
  </section>;
}
