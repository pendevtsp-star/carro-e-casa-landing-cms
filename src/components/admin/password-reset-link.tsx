"use client";

import { useState, useTransition } from "react";
import { createAdminPasswordResetLink } from "@/app/admin/actions";
import { CopyText } from "@/components/catalog/copy-text";

export function PasswordResetLink({ userId }: { userId: string }) {
  const [link, setLink] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  return (
    <div className="grid gap-2">
      <button type="button" disabled={pending} className="w-fit rounded-md border border-neutral-300 bg-white px-4 py-2 text-sm font-bold text-brand-dark disabled:opacity-60"
        onClick={() => {
          setLink("");
          setError("");
          start(async () => {
            try {
              const token = await createAdminPasswordResetLink(userId);
              if (!token) {
                setError("Este usuário não está ativo.");
                return;
              }
              const url = new URL("/admin/redefinir-senha", window.location.origin);
              url.hash = token;
              setLink(url.href);
            } catch {
              setError("Não foi possível gerar o link. Tente novamente.");
            }
          });
        }}>{pending ? "Gerando…" : "Gerar link para redefinir senha"}</button>
      {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
      {link && (
        <div className="grid gap-2">
          <p role="status" className="text-sm text-neutral-700">Link de uso único, válido por 24 horas. Envie somente ao titular da conta.</p>
          <CopyText value={link} label="Copiar link de redefinição" />
        </div>
      )}
    </div>
  );
}
