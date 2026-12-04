"use client";

import { useId, useRef, useState, useTransition } from "react";
import { saveAllCatalogVisibility } from "@/app/admin/catalog-actions";
import { Button } from "@/components/ui/button";

export function CatalogBulkVisibility() {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [activate, setActivate] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const label = activate ? "Ativar todos" : "Desativar todos";

  function open(next: boolean) {
    setActivate(next);
    setError("");
    dialog.current?.showModal();
  }

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Visibilidade de todos os itens">
        <button type="button" aria-haspopup="dialog" onClick={() => open(true)}
          className="min-h-10 rounded-md border border-neutral-200 bg-white px-3 text-sm font-semibold hover:border-brand-dark focus-visible:outline-2 focus-visible:outline-brand">
          Ativar todos
        </button>
        <button type="button" aria-haspopup="dialog" onClick={() => open(false)}
          className="min-h-10 rounded-md border border-red-200 bg-white px-3 text-sm font-semibold text-red-800 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-red-800">
          Desativar todos
        </button>
      </div>
      <p role="status" className="text-sm font-semibold text-green-800" hidden={!feedback}>{feedback}</p>
      <dialog ref={dialog} aria-labelledby={titleId} aria-describedby={titleId + "-descricao"}
        onCancel={event => { if (pending) event.preventDefault(); }}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border border-neutral-200 bg-white p-5 text-brand-dark shadow-xl backdrop:bg-brand-dark/45 sm:p-6">
        <form className="grid gap-4" onSubmit={event => {
          event.preventDefault();
          if (pending) return;
          start(async () => {
            setError("");
            const result = await saveAllCatalogVisibility(activate);
            if (result.error !== null) {
              setError(result.error);
              return;
            }
            const changed = result.count.toLocaleString("pt-BR");
            setFeedback(result.count === 0 ? "Nenhum item precisou mudar de visibilidade."
              : result.count === 1 ? (activate ? "1 item ativado." : "1 item desativado.")
              : changed + (activate ? " itens ativados." : " itens desativados."));
            dialog.current?.close();
          });
        }}>
          <h2 id={titleId} className="text-lg font-bold">{label}?</h2>
          <p id={titleId + "-descricao"} className="text-sm leading-relaxed text-neutral-700">
            {activate ? "Todos os produtos e kits serão exibidos na vitrine." : "Todos os produtos e kits serão ocultados da vitrine."}
            {" A ação inclui os itens fora dos filtros atuais."}
          </p>
          {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" autoFocus disabled={pending} onClick={() => dialog.current?.close()}
              className="min-h-11 rounded-md px-4 text-sm font-semibold underline hover:bg-neutral-100 disabled:opacity-60">Cancelar</button>
            <Button type="submit" variant={activate ? "primary" : "secondary"}
              className={activate ? undefined : "border-red-700 bg-red-700 text-white hover:border-red-800 hover:bg-red-800"} disabled={pending}>
              {pending ? "Salvando…" : label}
            </Button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
