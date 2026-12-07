
"use client";

import { Notification } from "@/components/admin/toast";

import { useState, useTransition } from "react";
import { prepareCustomerRecovery } from "@/app/admin/catalog-actions";
import { adminAction } from "@/components/admin/admin-controls";
import { CopyText } from "@/components/catalog/copy-text";

export function CatalogRecoveryLink({ orderId, phone }: { orderId: string; phone: string }) {
  const [link, setLink] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  return (
    <div className="grid gap-2 rounded-lg border border-neutral-200 p-3 text-sm">
      <p>Para recuperar os dados, confirme que a conversa do pedido está com o número <strong>{phone}</strong>.</p>
      <button type="button" className={adminAction} disabled={pending}
        onClick={() => startTransition(async () => {
          setError("");
          setLink("");
          try {
            const path = await prepareCustomerRecovery(orderId);
            if (!path) { setError("O acesso a este pedido está indisponível."); return; }
            setLink(new URL(path, window.location.origin).href);
          } catch { setError("Não foi possível gerar o link. Tente novamente."); }
        })}>{pending ? "Gerando…" : "Gerar link de recuperação"}</button>
      {link && <>
        <Notification message="Link de recuperação gerado." tone="success" />
        <CopyText notification value={link} label="Copiar link para o WhatsApp" />
        <p className="text-xs text-neutral-700">O link vale por 15 minutos e só pode ser usado uma vez.</p>
      </>}
      <Notification message={error} tone="error" />
    </div>
  );
}
