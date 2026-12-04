
"use client";

import { Package, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { adminAction, adminDangerAction } from "@/components/admin/admin-controls";

type Part = { productId: string; quantity: number };

export function CatalogKitFields({ existingKind, initial, products, stock }: {
  existingKind: "product" | "kit" | null;
  initial: Part[];
  stock: number;
  products: { id: string; name: string; code: string }[];
}) {
  const [kind, setKind] = useState(existingKind ?? "product");
  const [parts, setParts] = useState(() => initial.length ? initial : [{ productId: "", quantity: 1 }]);
  return (
    <div className="grid gap-3 rounded-xl border border-line bg-brand/10 p-4 sm:col-span-2">
      {!existingKind && <label className="grid gap-1 text-sm font-bold">Tipo
        <select name="kind" value={kind} onChange={event => setKind(event.target.value as "product" | "kit")} className="h-11 rounded-md border border-neutral-300 bg-white px-3 font-normal">
          <option value="product">Produto avulso</option><option value="kit">Kit</option>
        </select>
      </label>}
      {kind === "kit" ? (
        <>
          <h2 className="font-bold">Composição do kit</h2>
          {parts.map((part, index) => (
            <div key={index} className="flex flex-wrap items-end gap-2">
              <label className="grid flex-1 gap-1 text-sm">Componente {index + 1}
                <select name="componentId" required value={part.productId} onChange={event => {
                  const productId = event.target.value;
                  setParts(parts.map((current, i) => i === index ? { ...current, productId } : current));
                }} className="h-10 rounded-md border border-neutral-300 bg-white px-2">
                  <option value="">Selecione</option>
                  {part.productId && !products.some(product => product.id === part.productId) &&
                    <option value={part.productId}>Componente excluído, substitua ou remova</option>}
                  {products.map(product => <option key={product.id} value={product.id} disabled={parts.some((value, i) => i !== index && value.productId === product.id)}>{product.name} · {product.code}</option>)}
                </select>
              </label>
              <label className="grid gap-1 text-sm">Unidades
                <input name="componentQuantity" type="number" required min={1} max={99} value={Number.isNaN(part.quantity) ? "" : part.quantity}
                  onChange={event => {
                    const quantity = event.target.valueAsNumber;
                    setParts(parts.map((current, i) => i === index ? { ...current, quantity } : current));
                  }} className="h-10 w-20 rounded-md border border-neutral-300 px-2" />
              </label>
              <button type="button" disabled={parts.length === 1} className={adminDangerAction} onClick={() => setParts(parts.filter((_, i) => i !== index))}><Trash2 className="size-4" aria-hidden /> Remover</button>
            </div>
          ))}
          <button type="button" disabled={parts.length >= Math.min(products.length, 20)} className={adminAction}
            onClick={() => setParts([...parts, { productId: "", quantity: 1 }])}><Plus className="size-4" aria-hidden /> Adicionar componente</button>
        </>
      ) : <label className="grid max-w-xs gap-2 text-sm font-bold">
        <span className="flex items-center gap-2"><Package className="size-4" aria-hidden /> Estoque online (unidades)</span>
        <input name="stock" type="number" min={0} max={1_000_000} defaultValue={stock}
          required className="h-11 w-full rounded-lg border border-neutral-300 bg-white px-3 font-semibold tabular-nums" />
      </label>}
    </div>
  );
}
