"use client";

import { Notification } from "@/components/admin/toast";

import { useId, useRef, useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { deleteCatalogCategory } from "@/app/admin/catalog-actions";
import { adminAction, adminDangerAction } from "@/components/admin/admin-controls";
import { Button } from "@/components/ui/button";
import type { CategoryRemoval } from "@/lib/catalog-categories";

export function CatalogCategoryConfirmation({ name, count }: { name: string; count: number }) {
  const title = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [itemCount, setItemCount] = useState(count);
  const [operation, setOperation] = useState<CategoryRemoval>("move");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <>
      <button type="button" aria-haspopup="dialog" aria-label={"Excluir " + name}
        className={adminDangerAction} onClick={() => {
          setItemCount(count);
          setOperation("move");
          setError(null);
          dialog.current?.showModal();
        }}><Trash2 className="size-4" aria-hidden /> Excluir</button>
      <dialog ref={dialog} aria-labelledby={title} aria-describedby={title + "-descricao"}
        onCancel={event => { if (pending) event.preventDefault(); }}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border border-neutral-200 bg-white p-5 text-brand-dark shadow-xl backdrop:bg-brand-dark/45 sm:p-6">
        <form className="grid gap-4" onSubmit={event => {
          event.preventDefault();
          if (pending) return;
          setError(null);
          start(async () => {
            const message = await deleteCatalogCategory({ name, operation, count: itemCount });
            if (message) setError(message);
            else dialog.current?.close();
          });
        }}>
          <h2 id={title} className="break-words text-lg font-bold">Excluir {name}?</h2>
          <p id={title + "-descricao"} className="text-sm text-neutral-700">
            {itemCount === 1 ? "Esta categoria tem 1 item cadastrado." : itemCount > 1
              ? "Esta categoria tem " + itemCount.toLocaleString("pt-BR") + " itens cadastrados."
              : "Esta categoria está vazia."}
          </p>
          {itemCount > 0 && (
            <fieldset disabled={pending} className="grid gap-2 text-sm">
              <legend className="mb-2 font-semibold">O que fazer com os produtos e combos?</legend>
              <label className="flex items-center gap-2 rounded-md border border-neutral-200 p-3">
                <input type="radio" name="operation" checked={operation === "move"} onChange={() => setOperation("move")} />
                Mover para Sem categoria
              </label>
              <label className="flex items-center gap-2 rounded-md border border-red-200 p-3 text-red-800">
                <input type="radio" name="operation" checked={operation === "archive"} onChange={() => setOperation("archive")} />
                Excluir os itens também
              </label>
              {operation === "archive" && <p className="text-red-800">Combos de outras categorias que usam esses produtos ficarão indisponíveis até você ajustar a composição.</p>}
            </fieldset>
          )}
          <Notification message={error} tone="error" />
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" autoFocus disabled={pending} onClick={() => dialog.current?.close()}
              className={adminAction}>
              Cancelar
            </button>
            <Button type="submit" variant="secondary" disabled={pending}
              className="border-red-700 bg-red-700 text-white hover:border-red-800 hover:bg-red-800">
              {pending ? "Excluindo…" : operation === "archive" ? "Excluir categoria e itens" : "Excluir categoria"}
            </Button>
          </div>
        </form>
      </dialog>
    </>
  );
}
