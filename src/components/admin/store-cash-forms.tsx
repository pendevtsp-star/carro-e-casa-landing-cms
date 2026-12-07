"use client";

import { useActionState, useRef, type ReactNode } from "react";
import { closeCashAction, openCashAction, returnSaleAction } from "@/app/admin/store-actions";
import { adminDangerAction } from "@/components/admin/admin-controls";
import { Alert } from "@/components/admin/alert";
import { FormInput } from "@/components/admin/form-input";
import { CurrencyInput } from "@/components/catalog/currency-input";
import { Button } from "@/components/ui/button";
import { money } from "@/lib/catalog";

export function OpenStoreCash() {
  const [state, action, pending] = useActionState(openCashAction, {});
  return <form action={action} className="grid max-w-sm gap-3">
    <CurrencyInput label="Dinheiro inicial no caixa" name="openingCash" cents={0} required />
    {state.error && <Alert tone="warning">{state.error}</Alert>}
    <Button type="submit" className="w-fit" disabled={pending}>{pending ? "Abrindo…" : "Abrir caixa"}</Button>
  </form>;
}

function ConfirmOperation({ label, title, description, danger, children, action, pending, error }: {
  label: string; title: string; description: string; danger?: boolean; children: ReactNode;
  action: (data: FormData) => void; pending: boolean; error?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  return <>
    <Button type="button" variant={danger ? "secondary" : undefined} className={danger ? adminDangerAction : "w-fit"}
      onClick={() => { dialog.current?.showModal(); heading.current?.focus(); }}>{label}</Button>
    <dialog ref={dialog} aria-label={title}
      className="m-auto w-11/12 max-w-md rounded-2xl border border-line bg-white p-5 shadow-xl backdrop:bg-black/45 sm:p-6">
      <form action={action} className="grid gap-4">
        <h2 ref={heading} tabIndex={-1} className="text-lg font-bold">{title}</h2>
        <p className="text-sm text-stone-700">{description}</p>
        {children}
        {error && <Alert tone="warning">{error}</Alert>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="secondary" disabled={pending} onClick={() => dialog.current?.close()}>Voltar</Button>
          <Button type="submit" disabled={pending}>{pending ? "Salvando…" : "Confirmar"}</Button>
        </div>
      </form>
    </dialog>
  </>;
}

export function CloseStoreCash({ sessionId, expected }: { sessionId: string; expected: number }) {
  const [state, action, pending] = useActionState(closeCashAction, {});
  return <ConfirmOperation label="Fechar caixa" title="Fechar este caixa?"
    description={"O valor esperado na gaveta é " + money(expected) + ". Conte o dinheiro e informe o valor encontrado."}
    action={action} pending={pending} error={state.error}>
    <input type="hidden" name="sessionId" value={sessionId} />
    <CurrencyInput name="countedCash" label="Dinheiro contado na gaveta" required />
  </ConfirmOperation>;
}

export function ReturnStoreSale({ saleId, sessionId, number, cash }: { saleId: string; sessionId: string; number: string; cash: boolean }) {
  const [state, action, pending] = useActionState(returnSaleAction, {});
  if (state.saved) return <span role="status" className="text-sm font-semibold text-emerald-800">Devolução registrada</span>;
  return <ConfirmOperation label="Devolver venda" title={"Devolver a venda " + number + "?"}
    description={cash ? "Confirme após devolver o dinheiro. Os itens retornam ao estoque e a devolução entra no caixa aberto."
      : "Faça o estorno pelo meio de pagamento usado. Depois confirme aqui para devolver os itens ao estoque e registrar a devolução."}
    danger action={action} pending={pending} error={state.error}>
    <input type="hidden" name="saleId" value={saleId} />
    <input type="hidden" name="sessionId" value={sessionId} />
    <FormInput name="reason" label="Motivo da devolução" minLength={2} maxLength={160} required />
  </ConfirmOperation>;
}
