"use client";

import Link from "next/link";
import { useActionState, useSyncExternalStore } from "react";
import { resetAdminPassword } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";

function subscribe(listener: () => void) {
  window.addEventListener("hashchange", listener);
  return () => window.removeEventListener("hashchange", listener);
}

export function PasswordResetForm() {
  const token = useSyncExternalStore(subscribe, () => window.location.hash.slice(1), () => "");
  const [state, action, pending] = useActionState(resetAdminPassword, { ok: false, message: "" });
  const inputClass = "h-12 rounded-md border border-brand-dark/15 px-3 text-sm";

  if (state.ok || !token) {
    return (
      <div className="grid gap-4">
        <p role={state.ok ? "status" : undefined} className="text-sm text-neutral-700">
          {state.ok ? state.message : "Peça a um administrador da loja um link individual de redefinição e abra-o para escolher sua senha."}
        </p>
        <Link href="/admin/login" className="w-fit text-sm font-semibold underline underline-offset-4">Ir para o login</Link>
      </div>
    );
  }

  return (
    <form action={action} className="grid gap-4">
      <input type="hidden" name="token" value={token} />
      <label className="grid gap-2 text-sm font-semibold text-brand-dark">
        Nova senha
        <input name="password" type="password" autoComplete="new-password" minLength={12} maxLength={72}
          aria-describedby="password-reset-help" className={inputClass} required />
      </label>
      <p id="password-reset-help" className="text-sm text-neutral-700">Use pelo menos 12 caracteres.</p>
      <label className="grid gap-2 text-sm font-semibold text-brand-dark">
        Confirme a nova senha
        <input name="confirmation" type="password" autoComplete="new-password" minLength={12} maxLength={72}
          className={inputClass} required />
      </label>
      {state.message && <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">{state.message}</p>}
      <Button type="submit" disabled={pending}>{pending ? "Salvando…" : "Salvar nova senha"}</Button>
    </form>
  );
}
