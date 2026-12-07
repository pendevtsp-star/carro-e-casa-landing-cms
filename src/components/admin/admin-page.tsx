import { ChevronDown, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Toast } from "@/components/admin/toast";
import { AdminBadge, adminTones, type AdminTone } from "@/components/admin/admin-visual";
import { cn } from "@/lib/utils";

export function AdminPage({
  title,
  description,
  actions,
  saved,
  appearance,
  children,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  saved?: boolean;
  appearance?: { tone: AdminTone; icon: LucideIcon };
  children: React.ReactNode;
}) {
  const Icon = appearance?.icon;
  const theme = appearance ? adminTones[appearance.tone] : undefined;
  return (
    <div className="mx-auto grid max-w-7xl gap-5 sm:gap-6">
      <header className={cn("flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-background px-4 py-5 shadow-sm sm:px-6", theme?.surface)}>
        <div className={cn("flex min-w-0 items-start gap-3", !theme && "border-l-4 border-brand pl-3 sm:pl-4")}>
          {Icon && theme && <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl sm:size-12", theme.icon)}>
            <Icon className="size-5 sm:size-6" aria-hidden />
          </span>}
          <div className="min-w-0">
          <h1 className="text-balance text-2xl font-bold text-brand-dark sm:text-3xl">
            {title}
          </h1>
          {description ? (
            <p className="mt-2 max-w-3xl text-pretty text-sm leading-6 text-stone-700">
              {description}
            </p>
          ) : null}
          </div>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </header>
      <Toast saved={saved} />
      {children}
    </div>
  );
}

export function AdminRecord({ title, meta, tone, children }: { title: string; meta?: string; tone?: AdminTone; children: ReactNode }) {
  return (
    <details className="group min-w-0 rounded-xl border border-line bg-white shadow-sm">
      <summary className="flex min-h-14 cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 rounded-xl px-4 py-3 hover:bg-brand/10 focus-visible:outline-2 focus-visible:outline-offset-2 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1 break-words font-semibold">{title}</span>
        {meta && (tone ? <AdminBadge tone={tone}>{meta}</AdminBadge>
          : <span className="rounded-full bg-stone-100 px-2.5 py-1 text-xs font-medium text-stone-700">{meta}</span>)}
        <ChevronDown className="size-4 shrink-0 text-stone-600 group-open:rotate-180" aria-hidden />
      </summary>
      <div className="grid gap-4 border-t border-line p-4 sm:p-5">{children}</div>
    </details>
  );
}
