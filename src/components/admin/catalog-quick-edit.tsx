"use client";

import { useId, useRef, useState, useTransition } from "react";
import { Pencil } from "lucide-react";
import { saveCatalogQuickEdit } from "@/app/admin/catalog-actions";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function CatalogVisibility({ id, name, active }: { id: string; name: string; active: boolean }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <div>
      <button type="button" role="switch" aria-checked={active} aria-label={"Visibilidade de " + name} disabled={pending}
        className="inline-flex min-h-10 items-center gap-2 rounded-md px-1 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-brand disabled:opacity-60"
        onClick={() => start(async () => {
          setError(null);
          setError(await saveCatalogQuickEdit(id, { field: "active", expected: active }));
        })}>
        <span aria-hidden className={cn("relative h-5 w-9 shrink-0 rounded-full transition-colors", active ? "bg-green-700" : "bg-neutral-500")}>
          <span className={cn("absolute top-0.5 left-0.5 size-4 rounded-full bg-white transition-transform", active && "translate-x-4")} />
        </span>
        <span>{pending ? "Salvando…" : active ? "Visível" : "Oculto"}</span>
      </button>
      {error && <p role="alert" className="mt-1 text-xs text-red-800">{error}</p>}
    </div>
  );
}

export function CatalogStockEdit({ id, name, stock }: { id: string; name: string; stock: number }) {
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [pending, start] = useTransition();
  const [draft, setDraft] = useState(String(stock));
  const [expected, setExpected] = useState(stock);
  const [error, setError] = useState<string | null>(null);

  return (
    <>
      <button type="button" aria-haspopup="dialog" aria-label={"Editar saldo online de " + name}
        className="inline-flex min-h-9 items-center gap-2 rounded-md px-1 font-semibold text-brand-dark underline decoration-neutral-400 underline-offset-4 hover:bg-brand/15 focus-visible:outline-2 focus-visible:outline-brand"
        onClick={() => {
          setExpected(stock);
          setDraft(String(stock));
          setError(null);
          dialog.current?.showModal();
        }}>
        {stock.toLocaleString("pt-BR")} <Pencil size={13} aria-hidden />
      </button>
      <dialog ref={dialog} aria-labelledby={titleId}
        onCancel={event => { if (pending) event.preventDefault(); }}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border border-neutral-200 bg-white p-5 text-brand-dark shadow-xl backdrop:bg-brand-dark/45 sm:p-6">
        <form className="grid gap-4" onSubmit={event => {
          event.preventDefault();
          start(async () => {
            setError(null);
            const message = await saveCatalogQuickEdit(id, { field: "stock", expected, value: draft });
            setError(message);
            if (!message) dialog.current?.close();
          });
        }}>
          <div>
            <h2 id={titleId} className="text-lg font-bold">Editar saldo online</h2>
            <p className="mt-1 text-sm text-neutral-600">{name}</p>
          </div>
          <label className="grid gap-1 text-sm font-semibold">
            Quantidade para venda online
            <input type="number" min={0} max={1_000_000} step={1} required autoFocus
              className="h-11 rounded-md border border-neutral-400 px-3" value={draft}
              onChange={event => setDraft(event.target.value)} disabled={pending} />
          </label>
          {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" disabled={pending} onClick={() => dialog.current?.close()}
              className="rounded-md px-4 text-sm font-semibold underline hover:bg-neutral-100 disabled:opacity-60">Cancelar</button>
            <Button type="submit" disabled={pending}>{pending ? "Salvando…" : "Salvar saldo"}</Button>
          </div>
        </form>
      </dialog>
    </>
  );
}
