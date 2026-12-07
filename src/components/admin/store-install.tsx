"use client";

import { Download } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { adminAction } from "@/components/admin/admin-controls";
import { Notification } from "@/components/admin/toast";
import { Button } from "@/components/ui/button";

type InstallPrompt = Event & {
  prompt(): Promise<unknown>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export function StoreInstall() {
  const [prompt, setPrompt] = useState<InstallPrompt>();
  const [offline, setOffline] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const handlePrompt = (event: Event) => {
      event.preventDefault();
      setPrompt(event as InstallPrompt);
    };
    const connection = () => setOffline(!navigator.onLine);
    window.addEventListener("beforeinstallprompt", handlePrompt);
    window.addEventListener("online", connection);
    window.addEventListener("offline", connection);
    connection();
    if ("serviceWorker" in navigator) {
      void navigator.serviceWorker.register("/balcao-sw.js", { scope: "/admin/" }).catch(() => undefined);
    }
    return () => {
      window.removeEventListener("beforeinstallprompt", handlePrompt);
      window.removeEventListener("online", connection);
      window.removeEventListener("offline", connection);
    };
  }, []);

  async function install() {
    if (!prompt) {
      dialog.current?.showModal();
      return;
    }
    try {
      await prompt.prompt();
      await prompt.userChoice;
    } catch {
      dialog.current?.showModal();
    } finally {
      setPrompt(undefined);
    }
  }

  return <>
    <Notification message={offline ? "Sem conexão. Aguarde para continuar no balcão." : null} tone="warning" />
    {offline && <span className="rounded-lg bg-amber-100 px-3 py-2 text-sm font-bold text-amber-950">Sem conexão</span>}
    <button type="button" onClick={install} className={adminAction + " [@media(display-mode:standalone)]:hidden"}>
      <Download className="size-4" aria-hidden /> Instalar balcão
    </button>
    <dialog ref={dialog} aria-label="Instalar o balcão" className="m-auto w-11/12 max-w-md rounded-2xl bg-white p-6 shadow-xl backdrop:bg-black/50">
      <div className="grid gap-3">
        <h2 className="text-lg font-bold">Instalar o balcão</h2>
        <p className="text-sm leading-6">No Chrome ou Edge, procure o ícone de instalação na barra de endereços ou a opção de instalar no menu do navegador.</p>
        <p className="text-sm leading-6">O atalho abre o balcão em uma janela própria. O registro das vendas usa a conexão com o sistema.</p>
        <Button type="button" className="w-fit" onClick={() => dialog.current?.close()}>Entendi</Button>
      </div>
    </dialog>
  </>;
}
