"use client";

import { useActionState } from "react";
import { cancelQuoteAction } from "@/app/admin/store-actions";
import { adminDangerAction } from "@/components/admin/admin-controls";
import { Alert } from "@/components/admin/alert";

export function CancelStoreQuote({ id, version }: { id: string; version: string }) {
  const [state, action, pending] = useActionState(cancelQuoteAction, {});
  if (state.saved) return <p role="status" className="text-sm font-medium text-stone-700">Orçamento cancelado</p>;
  return <details>
    <summary className={adminDangerAction + " cursor-pointer"}>Cancelar orçamento</summary>
    <form action={action} className="mt-3 grid w-fit gap-2 rounded-lg border border-red-200 p-3">
      <input type="hidden" name="quoteId" value={id} />
      <input type="hidden" name="quoteVersion" value={version} />
      <p className="text-sm">O orçamento fica no histórico e deixa de poder virar uma venda.</p>
      {state.error && <Alert tone="warning">{state.error}</Alert>}
      <button className={adminDangerAction} type="submit" disabled={pending}>{pending ? "Cancelando…" : "Confirmar cancelamento"}</button>
    </form>
  </details>;
}
