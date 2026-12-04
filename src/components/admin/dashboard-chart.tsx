import { CalendarDays, ChevronDown } from "lucide-react";
import { adminAction } from "@/components/admin/admin-controls";
import type { DailyCount } from "@/lib/admin-overview";
import { cn } from "@/lib/utils";

const number = new Intl.NumberFormat("pt-BR");

function dateLabel(date: string) {
  const [, month, day] = date.split("-");
  return day + "/" + month;
}

export function DashboardChart({ title, rows, color, unit, empty }: {
  title: string; rows: DailyCount[]; color: string; unit: [singular: string, plural: string]; empty: string;
}) {
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  const maximum = Math.max(4, Math.ceil(Math.max(...rows.map(row => row.count)) / 4) * 4);
  return (
    <section className="min-w-0 rounded-xl border border-stone-200 bg-white p-4 shadow-sm sm:p-5" aria-label={title}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-balance text-base font-bold">{title}</h2>
          <p className="mt-1 text-sm text-stone-600">{number.format(total)} {unit[total === 1 ? 0 : 1]}</p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-lg bg-stone-100 px-2.5 py-1.5 text-xs font-medium text-stone-700">
          <CalendarDays className="size-3.5" aria-hidden />{dateLabel(rows[0].date)} a {dateLabel(rows.at(-1)!.date)}
        </span>
      </div>
      <div className="mt-5 grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 gap-y-2" aria-hidden="true">
        <div className="-my-1.5 flex flex-col items-end justify-between text-xs tabular-nums text-stone-600">
          {[4, 3, 2, 1, 0].map(step => <span key={step}>{number.format(maximum * step / 4)}</span>)}
        </div>
        <div className="relative grid h-36 min-w-0 grid-cols-14 items-end gap-1 sm:h-40 sm:gap-2">
          <div className="pointer-events-none absolute inset-0 flex flex-col justify-between">
            {[4, 3, 2, 1, 0].map(step => <span key={step} className="border-t border-stone-200" />)}
          </div>
          {rows.map(({ date, count }) => (
            <div key={date} className="relative flex h-full min-w-0 items-end" title={dateLabel(date) + " · " + number.format(count)}>
              <div className={cn("w-full rounded-t-sm", count ? color : "bg-stone-200")} style={{ height: count ? count / maximum * 100 + "%" : "2px" }} />
            </div>
          ))}
        </div>
        <div className="col-start-2 grid grid-cols-14 gap-1 text-center text-xs tabular-nums text-stone-600 sm:gap-2">
          {rows.map(({ date }, index) => (
            <span key={date} className={cn(index % 3 !== 0 && index !== rows.length - 1 && "invisible")}>
              {dateLabel(date).slice(0, 2)}
            </span>
          ))}
        </div>
      </div>
      {total === 0 && <p className="mt-3 text-sm text-stone-600">{empty}</p>}
      <details className="group mt-3 text-sm">
        <summary className={adminAction + " cursor-pointer list-none [&::-webkit-details-marker]:hidden"}>
          Ver números por dia <ChevronDown className="size-4 group-open:rotate-180" aria-hidden />
        </summary>
        <table className="mt-3 w-full text-left tabular-nums">
          <caption className="sr-only">{title}</caption>
          <thead><tr className="border-b border-stone-200"><th scope="col" className="p-1.5">Data</th><th scope="col" className="p-1.5 text-right">Total</th></tr></thead>
          <tbody>{rows.map(row => <tr key={row.date} className="border-b border-stone-100"><th scope="row" className="p-1.5 font-normal">{dateLabel(row.date)}</th><td className="p-1.5 text-right">{number.format(row.count)}</td></tr>)}</tbody>
        </table>
      </details>
    </section>
  );
}
