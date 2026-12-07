"use client";

import { useActionState, useRef } from "react";
import { cancelQuoteAction, reserveQuoteAction } from "@/app/admin/store-actions";
import { adminDangerAction } from "@/components/admin/admin-controls";
import { Notification, useAdminNotification } from "@/components/admin/toast";
import { Button } from "@/components/ui/button";

type QuoteVersion = { id: string; version: string };

export function ReserveStoreQuote({ id, version }: QuoteVersion) {
  const [state, action, pending] = useActionState(reserveQuoteAction, {});
  return <form action={action}>
    <input type="hidden" name="quoteId" value={id} />
    <input type="hidden" name="quoteVersion" value={version} />
    <Notification message={state.error} tone="error" trigger={state} />
    <Button type="submit" disabled={pending}>{pending ? "Reservando…" : "Criar pedido e reservar"}</Button>
  </form>;
}

export function CancelStoreQuote({ id, version, order }: QuoteVersion & { order?: boolean }) {
  const notify = useAdminNotification();
  const dialog = useRef<HTMLDialogElement>(null);
  const [state, action, pending] = useActionState(async (previous: Parameters<typeof cancelQuoteAction>[0], data: FormData) => {
    const result = await cancelQuoteAction(previous, data);
    if (result.saved) {
      dialog.current?.close();
      notify(order ? "Pedido cancelado. Estoque liberado." : "Orçamento cancelado.", "success");
    }
    return result;
  }, {});
  if (state.saved) return null;
  const title = order ? "Cancelar pedido" : "Cancelar orçamento";
  return <>
    <button type="button" className={adminDangerAction} onClick={() => dialog.current?.showModal()}>{title}</button>
    <dialog ref={dialog} aria-labelledby="cancel-store-quote-title"
      className="m-auto max-w-[min(28rem,calc(100%-2rem))] rounded-2xl border border-rose-200 bg-white p-5 shadow-xl backdrop:bg-black/45">
    <form action={action} className="grid gap-4">
      <h2 id="cancel-store-quote-title" className="text-lg font-bold">{title}?</h2>
      <input type="hidden" name="quoteId" value={id} />
      <input type="hidden" name="quoteVersion" value={version} />
      <p className="text-sm">{order ? "Os itens reservados voltam ao saldo disponível. O pedido fica no histórico."
        : "O orçamento fica no histórico e deixa de poder virar uma venda."}</p>
      <Notification message={state.error} tone="error" trigger={state} />
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="secondary" disabled={pending} onClick={() => dialog.current?.close()}>Voltar</Button>
        <button className={adminDangerAction} type="submit" disabled={pending}>{pending ? "Cancelando…" : "Confirmar cancelamento"}</button>
      </div>
    </form>
    </dialog>
  </>;
}
