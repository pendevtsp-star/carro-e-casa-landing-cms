"use client";

import { Plus, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { savePurchaseAction } from "@/app/admin/finance-actions";
import { adminAction } from "@/components/admin/admin-controls";
import { FinanceOperationForm, FinanceSubmit } from "@/components/admin/finance-operation-form";
import { FormInput, FormSelect, FormTextarea } from "@/components/admin/form-input";
import { CarrierSelect } from "@/components/admin/carrier-select";
import { CurrencyInput } from "@/components/catalog/currency-input";
import { money } from "@/lib/catalog";
import type { CarrierOption } from "@/lib/store-carriers";

type Product = { id: string; code: string; name: string; pricing: { purchaseCost: number } | null };
type Line = { code: string; quantity: number; unitCost: number | null };
type Draft = { id: string; version: string; supplierId: string; carrier?: CarrierOption | null; expectedOn: string; notes: string | null; lines: Line[] };

export function StorePurchaseForm({ requestId, products, suppliers, carriers, draft }: {
  requestId: string; products: Product[]; suppliers: { id: string; name: string }[]; carriers: CarrierOption[]; draft?: Draft;
}) {
  const [rows, setRows] = useState(() => (draft?.lines ?? [{ code: "", quantity: 1, unitCost: null }]).map((line, key) => ({ ...line, key })));
  const next = useRef(rows.length);
  const productsByCode = new Map(products.map(product => [product.code, product]));
  const total = rows.reduce((sum, line) => sum + line.quantity * (line.unitCost ?? 0), 0);
  function update(key: number, data: Partial<Line>) {
    setRows(old => old.map(row => row.key === key ? { ...row, ...data } : row));
  }

  return <FinanceOperationForm action={savePurchaseAction}>
    <input type="hidden" name="requestId" value={requestId} />
    {draft && <><input type="hidden" name="id" value={draft.id} /><input type="hidden" name="version" value={draft.version} /></>}
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      <FormSelect label="Fornecedor" name="supplierId" required defaultValue={draft?.supplierId ?? ""}
        options={[{ value: "", label: "Selecione o fornecedor" }, ...suppliers.map(item => ({ value: item.id, label: item.name }))]} />
      <CarrierSelect carriers={carriers} assigned={draft?.carrier} />
      <FormInput label="Previsão de entrega (opcional)" name="expectedOn" type="date" defaultValue={draft?.expectedOn} />
    </div>
    <FormTextarea label="Observações para o fornecedor" name="notes" defaultValue={draft?.notes} rows={2} />
    <datalist id="purchase-products">{products.map(product => <option key={product.id} value={product.code}>{product.name}</option>)}</datalist>
    <div className="grid gap-2">{rows.map((row, index) => {
      const product = productsByCode.get(row.code);
      return <fieldset key={row.key} className="grid items-start gap-3 rounded-xl border border-indigo-100 bg-indigo-50/50 p-3 sm:grid-cols-[minmax(0,1.5fr)_minmax(6rem,.6fr)_minmax(8rem,1fr)_auto]">
        <legend className="px-1 text-sm font-semibold">Item {index + 1}</legend>
        <input type="hidden" name="productId" value={product?.id ?? ""} />
        <label className="grid min-w-0 gap-2 text-sm font-semibold">
          Produto
          <input type="text" value={row.code} list="purchase-products" required maxLength={120} autoComplete="off"
            onChange={event => { const code = event.target.value; update(row.key, { code, unitCost: productsByCode.get(code)?.pricing?.purchaseCost ?? null }); }}
            placeholder="Busque por nome ou código" className="h-11 rounded-lg border border-line bg-white px-3 font-normal" />
          {product && <span className="text-xs font-normal text-stone-700">{product.name}</span>}
        </label>
        <label className="grid gap-2 text-sm font-semibold">Unidades
          <input name="quantity" type="number" min={1} max={1_000_000} required value={row.quantity || ""}
            onChange={event => update(row.key, { quantity: Number(event.target.value) })} className="h-11 rounded-lg border border-line bg-white px-3 font-normal" />
        </label>
        <CurrencyInput key={row.code} label="Custo unitário" name="cost" cents={row.unitCost} required onCentsChange={value => update(row.key, { unitCost: value })} />
        <button type="button" className={adminAction + " mt-7 text-rose-800"} aria-label={"Remover item " + (index + 1)} disabled={rows.length <= 1}
          onClick={() => setRows(items => items.filter(item => item.key !== row.key))}><Trash2 className="size-4" aria-hidden /></button>
      </fieldset>;
    })}</div>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <button type="button" className={adminAction} disabled={rows.length >= 100} onClick={() => {
        const key = next.current++;
        setRows(old => [...old, { key, code: "", quantity: 1, unitCost: null }]);
      }}><Plus className="size-4" aria-hidden /> Adicionar produto</button>
      <strong>Valor previsto {money(total)}</strong>
    </div>
    <FinanceSubmit>Salvar rascunho</FinanceSubmit>
  </FinanceOperationForm>;
}
