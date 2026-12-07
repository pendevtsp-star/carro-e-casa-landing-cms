"use client";

import { Calculator, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, type ReactNode } from "react";

export function StoreMarkupDialog({ product, back, children }: { product: string; back: string; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const router = useRouter();

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);

  return <dialog ref={dialog} aria-labelledby={title} onClose={() => router.replace(back, { scroll: false })}
    className="m-auto max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-2xl overflow-y-auto overscroll-contain rounded-2xl border border-violet-200 bg-white p-0 text-brand-dark shadow-2xl backdrop:bg-black/55">
    <header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-violet-200 bg-violet-50 px-4 py-3 sm:px-5">
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-violet-700 text-white"><Calculator className="size-4" aria-hidden /></span>
        <div className="min-w-0">
          <h2 id={title} className="text-base font-bold">Configurar markup</h2>
          <p className="break-words text-sm text-stone-700">{product}</p>
        </div>
      </div>
      <button type="button" autoFocus aria-label="Fechar configurações" onClick={() => dialog.current?.close()}
        className="grid size-10 shrink-0 place-items-center rounded-lg border border-violet-200 bg-white text-violet-950 hover:bg-violet-100 focus-visible:outline-2">
        <X className="size-5" aria-hidden />
      </button>
    </header>
    <div className="p-3 sm:p-4">{children}</div>
  </dialog>;
}
