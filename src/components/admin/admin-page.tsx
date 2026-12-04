import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import { Toast } from "@/components/admin/toast";

export function AdminPage({
  title,
  description,
  actions,
  saved,
  children,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  saved?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto grid max-w-7xl gap-5 sm:gap-6">
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-background px-4 py-5 shadow-sm sm:px-6">
        <div className="min-w-0 border-l-4 border-brand pl-3 sm:pl-4">
          <h1 className="text-balance text-2xl font-bold text-brand-dark sm:text-3xl">
            {title}
          </h1>
          {description ? (
            <p className="mt-2 max-w-3xl text-pretty text-sm leading-6 text-stone-700">
              {description}
            </p>
          ) : null}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </header>
      <Toast saved={saved} />
      {children}
    </div>
  );
}

export function AdminRecord({ title, meta, children }: { title: string; meta?: string; children: ReactNode }) {
  return (
    <details className="group min-w-0 rounded-xl border border-line bg-white shadow-sm">
      <summary className="flex min-h-14 cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 rounded-xl px-4 py-3 hover:bg-brand/10 focus-visible:outline-2 focus-visible:outline-offset-2 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1 break-words font-semibold">{title}</span>
        {meta && <span className="rounded-full bg-stone-100 px-2.5 py-1 text-xs font-medium text-stone-700">{meta}</span>}
        <ChevronDown className="size-4 shrink-0 text-stone-600 group-open:rotate-180" aria-hidden />
      </summary>
      <div className="grid gap-4 border-t border-line p-4 sm:p-5">{children}</div>
    </details>
  );
}
