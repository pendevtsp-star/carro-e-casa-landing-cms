"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { saveCatalogPromotionDialogAction } from "@/app/admin/catalog-actions";
import { CatalogPromotionConfirmation } from "@/components/admin/catalog-promotion-confirmation";
import { FormCheckbox } from "@/components/admin/form-input";
import { PromotionPeriodFields } from "@/components/admin/promotion-fields";
import { CurrencyInput } from "@/components/catalog/currency-input";
import { Button } from "@/components/ui/button";
import { money } from "@/lib/catalog";

import type { PromotionSnapshot } from "@/lib/catalog-promotions";

export function CatalogPromotionDialog({ id, name, ...promotion }: PromotionSnapshot & { id: string; name: string }) {
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [snapshot, setSnapshot] = useState<PromotionSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    if (snapshot && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [snapshot]);

  const actionLabel = promotion.promotionPrice === null ? "Criar promoção" : "Editar promoção";

  return (
    <>
      <button type="button" aria-haspopup="dialog" aria-label={actionLabel + " de " + name}
        className="min-h-7 whitespace-nowrap rounded px-2 text-xs font-semibold underline focus-visible:outline-2 focus-visible:outline-brand"
        onClick={() => { setError(null); setSnapshot(promotion); }}>
        {actionLabel}
      </button>
      {snapshot && (
        <dialog ref={dialog} aria-labelledby={titleId} aria-describedby={titleId + "-produto"}
          onClose={event => { if (event.target === event.currentTarget) setSnapshot(null); }}
          onCancel={event => { if (pending) event.preventDefault(); }}
          className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md overflow-y-auto whitespace-normal rounded-xl border border-neutral-200 bg-white p-5 text-brand-dark shadow-xl backdrop:bg-brand-dark/45 sm:p-6">
          <form className="grid gap-4" onSubmit={event => {
            event.preventDefault();
            if (pending) return;
            const form = new FormData(event.currentTarget);
            start(async () => {
              setError(null);
              const message = await saveCatalogPromotionDialogAction(form, snapshot);
              setError(message);
              if (!message) dialog.current?.close();
            });
          }}>
            <div>
              <h2 id={titleId} className="text-lg font-bold">{snapshot.promotionPrice === null ? "Criar promoção" : "Editar promoção"}</h2>
              <p id={titleId + "-produto"} className="mt-1 text-sm text-neutral-600">{name} · Preço normal {money(snapshot.price)}</p>
            </div>
            <input type="hidden" name="id" value={id} />
            <fieldset disabled={pending} className="grid gap-4">
              <CurrencyInput label="Preço promocional" name="promotionPrice" cents={snapshot.promotionPrice} required />
              <details open={snapshot.promotionPrice !== null} className="rounded-md border border-neutral-200 p-3">
                <summary className="cursor-pointer text-sm font-semibold">Período e descontos opcionais</summary>
                <div className="mt-3 grid gap-3">
                  <PromotionPeriodFields product={snapshot} />
                  <FormCheckbox label="Acumula com desconto por pagamento" name="stackDiscount" defaultChecked={snapshot.stackDiscount}
                    help="Vale quando as regras gerais e da categoria seguem a opção do produto." />
                </div>
              </details>
            </fieldset>
            {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" disabled={pending} onClick={() => dialog.current?.close()}
                className="rounded-md px-4 text-sm font-semibold underline hover:bg-neutral-100 disabled:opacity-60">Cancelar</button>
              <Button type="submit" disabled={pending}>{pending ? "Salvando…" : "Salvar promoção"}</Button>
            </div>
          </form>
          {snapshot.promotionPrice !== null && !pending && (
            <div className="mt-3 border-t border-neutral-200 pt-3">
              <CatalogPromotionConfirmation id={id} name={name} operation="delete" snapshot={snapshot}
                onConfirmed={() => dialog.current?.close()} />
            </div>
          )}
        </dialog>
      )}
    </>
  );
}
