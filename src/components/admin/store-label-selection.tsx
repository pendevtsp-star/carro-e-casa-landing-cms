"use client";

import { Printer } from "lucide-react";
import { createContext, useContext, useEffect, useMemo, useRef, useSyncExternalStore, type ReactNode } from "react";
import { adminAction } from "@/components/admin/admin-controls";
import { useAdminNotification } from "@/components/admin/toast";
import { Button } from "@/components/ui/button";
import { maxLabelProducts } from "@/lib/store-label-batch";

const eventName = "carro-casa-label-selection";
const empty = "[]";
const fallback = new Map<string, string>();
const Selection = createContext<{ ids: Set<string>; select: (ids: string[], checked: boolean) => void } | null>(null);

function subscribe(callback: () => void) {
  window.addEventListener(eventName, callback);
  return () => window.removeEventListener(eventName, callback);
}

export function StoreLabelSelection({ operator, children }: { operator: string; children: ReactNode }) {
  const key = "carro-casa:etiquetas:" + operator;
  const snapshot = useSyncExternalStore(subscribe, () => {
    try { return sessionStorage.getItem(key) ?? empty; }
    catch { return fallback.get(key) ?? empty; }
  }, () => empty);
  const ids = useMemo(() => {
    try {
      const stored: unknown = JSON.parse(snapshot);
      return new Set(Array.isArray(stored) ? stored.filter((id): id is string => typeof id === "string" && /^[a-z0-9]{1,64}$/i.test(id)).slice(0, maxLabelProducts) : []);
    } catch { return new Set<string>(); }
  }, [snapshot]);
  const notify = useAdminNotification();

  function store(selection: Set<string>) {
    const data = JSON.stringify([...selection]);
    try { sessionStorage.setItem(key, data); } catch { fallback.set(key, data); }
    window.dispatchEvent(new Event(eventName));
  }

  function select(targets: string[], checked: boolean) {
    const next = new Set(ids);
    for (const id of targets) {
      if (checked) next.add(id); else next.delete(id);
    }
    if (next.size > maxLabelProducts) {
      notify("Selecione até " + maxLabelProducts + " produtos por lote de etiquetas.", "warning");
      return;
    }
    store(next);
  }

  return <Selection.Provider value={{ ids, select }}>
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-200 bg-sky-50 p-3">
      <div>
        <p className="text-sm font-bold text-sky-950">Etiquetas em lote</p>
        <p className="text-xs text-sky-900">{ids.size > 0 ? ids.size + (ids.size === 1 ? " produto selecionado" : " produtos selecionados")
          : "Selecione os produtos na tabela."}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {ids.size > 0 && <button type="button" className={adminAction} onClick={() => store(new Set())}>Limpar seleção</button>}
        {ids.size ? <Button href={"/admin/imprimir/etiquetas?" + new URLSearchParams({ itens: [...ids].join(",") })} className="h-10">
          <Printer className="size-4" aria-hidden /> Preparar etiquetas
        </Button> : <Button disabled className="h-10"><Printer className="size-4" aria-hidden /> Preparar etiquetas</Button>}
      </div>
    </div>
    {children}
  </Selection.Provider>;
}

export function StoreLabelCheckbox({ id, name }: { id: string; name: string }) {
  const selection = useContext(Selection);
  return <input type="checkbox" aria-label={"Selecionar etiqueta de " + name} checked={selection?.ids.has(id) ?? false}
    className="size-4 accent-sky-700"
    onChange={event => selection?.select([id], event.target.checked)} />;
}

export function SelectStoreLabelPage({ products }: { products: string[] }) {
  const selection = useContext(Selection);
  const input = useRef<HTMLInputElement>(null);
  const checked = products.filter(id => selection?.ids.has(id)).length;
  useEffect(() => {
    if (input.current) input.current.indeterminate = checked > 0 && checked < products.length;
  }, [checked, products.length]);
  return <input ref={input} type="checkbox" aria-label="Selecionar etiquetas desta página" checked={checked === products.length && checked > 0}
    className="size-4 accent-sky-700"
    onChange={event => selection?.select(products, event.target.checked)} />;
}
