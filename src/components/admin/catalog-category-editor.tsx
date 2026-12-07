"use client";

import { Notification } from "@/components/admin/toast";

import { useId, useRef, useState, useTransition } from "react";
import { Pencil } from "lucide-react";
import { renameCatalogCategory } from "@/app/admin/catalog-actions";
import { adminAction } from "@/components/admin/admin-controls";
import { FormInput } from "@/components/admin/form-input";
import { Button } from "@/components/ui/button";

export function CatalogCategoryEditor({ name }: { name: string }) {
  const title = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <>
      <button type="button" aria-label={"Editar " + name} aria-haspopup="dialog" className={adminAction} onClick={() => {
        setError(null);
        dialog.current?.querySelector("form")?.reset();
        dialog.current?.showModal();
        dialog.current?.querySelector("input")?.select();
      }}><Pencil className="size-4" aria-hidden /> Editar</button>
      <dialog ref={dialog} aria-labelledby={title} onCancel={event => { if (pending) event.preventDefault(); }}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border border-neutral-200 bg-white p-5 text-brand-dark shadow-xl backdrop:bg-brand-dark/45 sm:p-6">
        <form className="grid gap-4" onSubmit={event => {
          event.preventDefault();
          if (pending) return;
          const form = new FormData(event.currentTarget);
          setError(null);
          start(async () => {
            const message = await renameCatalogCategory(name, form);
            if (message) setError(message);
            else dialog.current?.close();
          });
        }}>
          <h2 id={title} className="text-lg font-bold">Editar categoria</h2>
          <fieldset disabled={pending} className="min-w-0">
            <FormInput label="Nome da categoria" name="name" defaultValue={name} maxLength={60} required />
          </fieldset>
          <Notification message={error} tone="error" />
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" disabled={pending} onClick={() => dialog.current?.close()}
              className={adminAction}>
              Cancelar
            </button>
            <Button type="submit" disabled={pending}>{pending ? "Salvando…" : "Salvar categoria"}</Button>
          </div>
        </form>
      </dialog>
    </>
  );
}
