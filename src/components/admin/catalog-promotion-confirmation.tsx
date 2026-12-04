"use client";

import { useId, useRef, useState, useTransition } from "react";
import { removeCatalogPromotionAction } from "@/app/admin/catalog-actions";
import type { PromotionRemoval, PromotionSnapshot } from "@/lib/catalog-promotions";

const actions = {
  end: { label: "Encerrar promoção", description: "A oferta termina agora e aparece como encerrada no painel." },
  cancel: { label: "Cancelar agendamento", description: "A oferta agendada será removida. O preço normal do produto será mantido." },
  delete: { label: "Excluir promoção", description: "O preço promocional e as datas da oferta serão excluídos. O produto continua cadastrado." },
} satisfies Record<PromotionRemoval, { label: string; description: string }>;

export function CatalogPromotionConfirmation({ id, name, operation, snapshot, onConfirmed }: {
  id: string;
  name: string;
  operation: PromotionRemoval;
  snapshot: PromotionSnapshot;
  onConfirmed?: () => void;
}) {
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [intent, setIntent] = useState({ operation, snapshot });
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const { label } = actions[operation];
  const confirmation = actions[intent.operation];

  return (
    <>
      <button type="button" aria-haspopup="dialog" aria-label={label + " de " + name}
        className="w-fit min-h-7 whitespace-nowrap rounded px-2 text-xs font-semibold text-red-800 underline focus-visible:outline-2 focus-visible:outline-brand"
        onClick={() => {
          setIntent({ operation, snapshot });
          setError(null);
          dialog.current?.showModal();
        }}>
        {label}
      </button>
      <dialog ref={dialog} aria-labelledby={titleId} aria-describedby={titleId + "-produto " + titleId + "-descricao"}
        onCancel={event => { if (pending) event.preventDefault(); }}
        className="m-auto w-[calc(100%-2rem)] max-w-md whitespace-normal rounded-xl border border-neutral-200 bg-white p-5 text-brand-dark shadow-xl backdrop:bg-brand-dark/45 sm:p-6">
        <h2 id={titleId} className="text-lg font-bold">{confirmation.label}?</h2>
        <p id={titleId + "-produto"} className="mt-1 break-words text-sm font-semibold">{name}</p>
        <p id={titleId + "-descricao"} className="mt-3 text-sm leading-relaxed text-neutral-700">{confirmation.description}</p>
        {error && <p role="alert" className="mt-3 text-sm text-red-800">{error}</p>}
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button type="button" autoFocus disabled={pending} onClick={() => dialog.current?.close()}
            className="rounded-md px-4 py-3 text-sm font-semibold underline hover:bg-neutral-100 disabled:opacity-60">Voltar</button>
          <button type="button" disabled={pending}
            className="rounded-md bg-red-700 px-4 py-3 text-sm font-semibold text-white hover:bg-red-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 disabled:opacity-60"
            onClick={() => start(async () => {
              setError(null);
              const message = await removeCatalogPromotionAction(id, intent.operation, intent.snapshot);
              setError(message);
              if (!message) {
                dialog.current?.close();
                onConfirmed?.();
              }
            })}>
            {pending ? "Salvando…" : confirmation.label}
          </button>
        </div>
      </dialog>
    </>
  );
}
