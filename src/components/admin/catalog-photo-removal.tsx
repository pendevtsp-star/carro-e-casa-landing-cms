"use client";

import { Notification } from "@/components/admin/toast";

import { Trash2 } from "lucide-react";
import { useId, useRef, useState, useTransition } from "react";
import { deleteCatalogPhotos } from "@/app/admin/catalog-actions";
import { adminAction } from "@/components/admin/admin-controls";
import { ProductPhoto } from "@/components/catalog/product-photo";
import type { CatalogPhotos } from "@/lib/catalog-photo-removal";

export function CatalogPhotoRemoval({ id, cover, gallery }: CatalogPhotos & { id: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const photos = [...new Set([cover, ...gallery].filter(Boolean))];
  if (!photos.length) return <p className="text-sm text-neutral-700">Sem fotos cadastradas.</p>;

  return (
    <div className="grid gap-3">
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {photos.map((url, index) => (
          <li key={url} className="grid gap-2 rounded-lg border border-neutral-200 p-2">
            <div className="relative aspect-square overflow-hidden rounded-md bg-neutral-100">
              <ProductPhoto imageUrl={url} alt="" fill sizes="(max-width: 640px) 40vw, 180px" className="object-contain" />
            </div>
            <label className="flex min-h-9 items-center gap-2 text-sm">
              <input type="checkbox" checked={selected.includes(url)} disabled={pending} className="size-4 accent-brand"
                onChange={event => {
                  const checked = event.currentTarget.checked;
                  setSelected(current => checked ? [...current, url] : current.filter(value => value !== url));
                }} />
              {url === cover ? "Selecionar capa" : "Selecionar foto " + (cover ? index : index + 1)}
            </label>
          </li>
        ))}
      </ul>
      <button type="button" aria-haspopup="dialog" disabled={!selected.length || pending}
        className="inline-flex min-h-10 w-fit items-center gap-2 rounded-lg border border-red-200 px-3 text-sm font-semibold text-red-800 hover:bg-red-50 disabled:opacity-50"
        onClick={() => { setError(null); dialog.current?.showModal(); }}>
        <Trash2 className="size-4" aria-hidden />Excluir fotos selecionadas
      </button>
      <dialog ref={dialog} role="alertdialog" aria-labelledby={title} aria-describedby={title + "-descricao"}
        onCancel={event => { if (pending) event.preventDefault(); }}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border border-neutral-200 bg-white p-5 text-brand-dark shadow-xl backdrop:bg-brand-dark/45 sm:p-6">
        <h2 id={title} className="text-lg font-bold">{selected.length === 1 ? "Excluir foto?" : "Excluir " + selected.length + " fotos?"}</h2>
        <p id={title + "-descricao"} className="mt-2 text-sm text-neutral-700">
          As fotos selecionadas serão retiradas deste produto. Se a capa for excluída, a próxima foto da galeria vira a capa. Quando não restar nenhuma foto, a loja exibirá a imagem padrão.
        </p>
        <Notification message={error} tone="error" />
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button type="button" autoFocus disabled={pending} onClick={() => dialog.current?.close()}
            className={adminAction}>Cancelar</button>
          <button type="button" disabled={pending}
            className="min-h-11 rounded-lg bg-red-700 px-4 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-60"
            onClick={() => start(async () => {
              setError(null);
              try {
                const result = await deleteCatalogPhotos({ id, cover, gallery, selected });
                if (result) setError(result);
                else { dialog.current?.close(); setSelected([]); }
              } catch { setError("Não foi possível excluir as fotos. Tente novamente."); }
            })}>{pending ? "Excluindo…" : "Confirmar exclusão"}</button>
        </div>
      </dialog>
    </div>
  );
}
