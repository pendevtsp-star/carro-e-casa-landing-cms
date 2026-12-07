"use client";

import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

export function StorePrintControls({ back, thermal }: { back: string; thermal: boolean }) {
  return <div className="mx-auto mb-6 flex max-w-xl flex-wrap items-center gap-2 print:hidden">
    <Button href={back} variant="secondary">Voltar</Button>
    <Button type="button" onClick={() => window.print()}><Printer className="size-4" aria-hidden /> Imprimir</Button>
    <p className="w-full text-xs leading-5 text-stone-600">{thermal
      ? "Selecione a impressora térmica, o papel configurado e escala de 100%. Desative cabeçalhos e rodapés do navegador."
      : "Selecione uma impressora ou salve como PDF na janela de impressão."}</p>
  </div>;
}
