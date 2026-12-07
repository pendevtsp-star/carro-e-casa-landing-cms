"use client";

import { useActionState, useState } from "react";
import { saveMarkupAction } from "@/app/admin/store-actions";
import { Alert } from "@/components/admin/alert";
import { adminAction, adminPanel } from "@/components/admin/admin-controls";
import { CurrencyInput } from "@/components/catalog/currency-input";
import { money } from "@/lib/catalog";
import { calculatePricing, parsePricingPercentage, pricingFields, type PricingInputs } from "@/lib/store-pricing";

const decimal = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });

export function StoreMarkupForm({ product, initial, version }: {
  product: { id: string; name: string; price: number };
  initial: PricingInputs | null;
  version: string;
}) {
  const [values, setValues] = useState<PricingInputs>(initial ?? {
    purchaseCost: 0, purchaseFees: 0, overhead: 0, taxes: 0, sellingFees: 0, profitMargin: 0,
  });
  const [state, action, pending] = useActionState(saveMarkupAction, {});
  const result = calculatePricing(values);
  const markup = result ? product.price / result.cost : null;

  return <form action={action} className={adminPanel} aria-label={"Markup de " + product.name}>
    <input type="hidden" name="productId" value={product.id} />
    <input type="hidden" name="expectedPrice" value={product.price} />
    <input type="hidden" name="pricingVersion" value={version} />
    <h2 className="text-lg font-bold">{product.name}</h2>
    <fieldset className="grid gap-3 sm:grid-cols-2">
      <legend className="mb-2 text-sm font-bold text-stone-800">Custo por unidade</legend>
      <CurrencyInput label="Custo de compra" name="purchaseCost" cents={initial?.purchaseCost}
        onCentsChange={value => setValues(previous => ({ ...previous, purchaseCost: value ?? 0 }))} required />
      <CurrencyInput label="Frete e despesas de compra" name="purchaseFees" cents={initial?.purchaseFees}
        onCentsChange={value => setValues(previous => ({ ...previous, purchaseFees: value ?? 0 }))} />
    </fieldset>
    <fieldset className="grid gap-3 sm:grid-cols-2">
      <legend className="mb-2 text-sm font-bold text-stone-800">Percentuais sobre o preço de venda</legend>
      {pricingFields.map(({ name, label }) => <label key={name} className="grid gap-1.5 text-sm font-semibold">
        {label}
        <input name={name} inputMode="decimal" defaultValue={initial ? decimal.format(initial[name] / 100) : ""}
          maxLength={5} placeholder="0" className="h-11 rounded-lg border border-line bg-white px-3 font-normal focus-visible:outline-2"
          onChange={event => {
            const value = parsePricingPercentage(event.target.value);
            setValues(previous => ({ ...previous, [name]: value }));
          }} />
      </label>)}
    </fieldset>
    <dl className="grid gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
      <div><dt>Preço atual</dt><dd className="text-lg font-bold">{money(product.price)}</dd></div>
      <div><dt>Markup atual</dt><dd className="text-lg font-bold">{markup === null ? "—" : decimal.format(markup) + "×"}</dd></div>
      <div><dt>Preço mínimo</dt><dd className="text-lg font-bold">{result ? money(result.minimum) : "—"}</dd></div>
      <div><dt>Preço sugerido</dt><dd className="text-lg font-bold">{result ? money(result.suggested) : "—"}</dd></div>
    </dl>
    {result && <p className="text-sm text-stone-700">Custo total de {money(result.cost)} por unidade. Markup sugerido de {decimal.format(result.multiplier)}×.</p>}
    {!result && values.purchaseCost > 0 && <Alert tone="warning">Confira os percentuais. Despesas e margem precisam somar menos de 100%.</Alert>}
    {state.error && <Alert tone="warning">{state.error}</Alert>}
    {state.saved && <Alert tone="success">Cálculo salvo.</Alert>}
    <div className="flex flex-wrap gap-2">
      <button className={adminAction} type="submit" disabled={pending || !result}>Salvar cálculo</button>
      <button className={adminAction + " border-amber-300 bg-amber-200"} type="submit" name="publish" value="yes"
        disabled={pending || !result || result.suggested > 99_999_999}>
        Aplicar preço ao produto
      </button>
    </div>
  </form>;
}
