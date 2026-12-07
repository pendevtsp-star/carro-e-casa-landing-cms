"use client";

import { useActionState } from "react";
import { cancelQuoteAction } from "@/app/admin/store-actions";
import { adminDangerAction } from "@/components/admin/admin-controls";
import { Notification, useAdminNotification } from "@/components/admin/toast";

export function CancelStoreQuote({ id, version }: { id: string; version: string }) {
  const notify = useAdminNotification();
  const [state, action, pending] = useActionState(async (previous: Parameters<typeof cancelQuoteAction>[0], data: FormData) => {
    const result = await cancelQuoteAction(previous, data);
    if (result.saved) notify("Orçamento cancelado.", "success");
    return result;
  }, {});
  if (state.saved) return null;
  return <details>
    <summary className={adminDangerAction + " cursor-pointer"}>Cancelar orçamento</summary>
    <form action={action} className="mt-3 grid w-fit gap-2 rounded-lg border border-red-200 p-3">
      <input type="hidden" name="quoteId" value={id} />
      <input type="hidden" name="quoteVersion" value={version} />
      <p className="text-sm">O orçamento fica no histórico e deixa de poder virar uma venda.</p>
      <Notification message={state.error} tone="error" trigger={state} />
      <button className={adminDangerAction} type="submit" disabled={pending}>{pending ? "Cancelando…" : "Confirmar cancelamento"}</button>
    </form>
  </details>;
}
