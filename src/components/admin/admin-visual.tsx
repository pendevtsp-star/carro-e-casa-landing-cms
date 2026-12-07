import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export const adminTones = {
  amber: { surface: "border-amber-200 bg-amber-50/75", icon: "bg-brand text-brand-dark", badge: "border-amber-200 bg-amber-100 text-amber-950" },
  emerald: { surface: "border-emerald-200 bg-emerald-50/70", icon: "bg-emerald-700 text-white", badge: "border-emerald-200 bg-emerald-100 text-emerald-950" },
  sky: { surface: "border-sky-200 bg-sky-50/75", icon: "bg-sky-700 text-white", badge: "border-sky-200 bg-sky-100 text-sky-950" },
  indigo: { surface: "border-indigo-200 bg-indigo-50/75", icon: "bg-indigo-600 text-white", badge: "border-indigo-200 bg-indigo-100 text-indigo-950" },
  violet: { surface: "border-violet-200 bg-violet-50/75", icon: "bg-violet-700 text-white", badge: "border-violet-200 bg-violet-100 text-violet-950" },
  rose: { surface: "border-rose-200 bg-rose-50/75", icon: "bg-rose-700 text-white", badge: "border-rose-200 bg-rose-100 text-rose-950" },
  stone: { surface: "border-stone-200 bg-stone-50", icon: "bg-stone-700 text-white", badge: "border-stone-200 bg-stone-100 text-stone-800" },
};

export type AdminTone = keyof typeof adminTones;

export function AdminBadge({ children, tone = "stone", icon: Icon, className }: {
  children: ReactNode; tone?: AdminTone; icon?: LucideIcon; className?: string;
}) {
  return <span className={cn("inline-flex w-fit max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold", adminTones[tone].badge, className)}>
    {Icon && <Icon className="size-3.5 shrink-0" aria-hidden />}{children}
  </span>;
}

export function AdminSectionTitle({ children, icon: Icon, tone, id }: {
  children: ReactNode; icon: LucideIcon; tone: AdminTone; id?: string;
}) {
  return <h2 id={id} className="flex min-w-0 items-center gap-2.5 text-lg font-bold text-brand-dark">
    <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl", adminTones[tone].icon)}><Icon className="size-4" aria-hidden /></span>
    <span className="min-w-0 break-words">{children}</span>
  </h2>;
}

export function AdminMeasure({ label, value, icon: Icon, tone = "stone", emphasis = false }: {
  label: string; value: ReactNode; tone?: AdminTone; icon?: LucideIcon; emphasis?: boolean;
}) {
  return <div className={cn(
    "grid min-w-0 content-start gap-1 rounded-xl border px-3 py-3 sm:px-4",
    emphasis ? "border-brand-dark bg-brand-dark text-white" : adminTones[tone].surface,
  )}>
    <dt className={cn("flex items-center gap-1.5 text-sm font-semibold", emphasis ? "text-white/85" : "text-stone-700")}>
      {Icon && <Icon className="size-4 shrink-0" aria-hidden />}{label}
    </dt>
    <dd className={cn("min-w-0 break-words text-xl font-bold tabular-nums", emphasis ? "text-brand" : "text-brand-dark")}>{value}</dd>
  </div>;
}
