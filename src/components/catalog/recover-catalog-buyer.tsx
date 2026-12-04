
"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { recoverCatalogBuyer } from "@/app/loja/actions";

export function RecoverCatalogBuyer() {
  const [status, setStatus] = useState<"idle" | "success" | "error">("idle");
  const [pending, startTransition] = useTransition();
  return (
    <section className="mx-auto grid max-w-lg gap-4 rounded-xl border border-neutral-200 bg-white p-6">
      <h1 className="text-2xl font-extrabold">Recuperar dados de compras</h1>
      {status === "idle" && <>
        <p className="text-sm text-neutral-700">Vincule este navegador ao cadastro que a loja liberou pelo WhatsApp.</p>
        <button type="button" disabled={pending} className="w-fit rounded-lg bg-brand px-4 py-2 text-sm font-bold"
          onClick={() => startTransition(async () => {
            const token = window.location.hash.slice(1);
            try {
              setStatus(await recoverCatalogBuyer(token) ? "success" : "error");
            } catch { setStatus("error"); }
          })}>{pending ? "Recuperando…" : "Usar meus dados neste aparelho"}</button>
      </>}
      {status === "success" && <p role="status" className="text-sm">Aparelho vinculado. Informe seu telefone ou CNPJ na finalização para encontrar os dados salvos.</p>}
      {status === "error" && <p role="alert" className="text-sm">Este link expirou ou já foi usado. Você pode pedir outro à loja pelo WhatsApp.</p>}
      <Link href="/loja" className="w-fit text-sm font-bold underline">Abrir loja</Link>
    </section>
  );
}
