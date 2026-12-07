"use client";

import { Calculator, CircleDollarSign, Percent } from "lucide-react";
import { useActionState, useState } from "react";
import { saveMarkupAction } from "@/app/admin/store-actions";
import { Alert } from "@/components/admin/alert";
import { adminAction, adminPanel } from "@/components/admin/admin-controls";
import { AdminMeasure, AdminSectionTitle } from "@/components/admin/admin-visual";
import { cn } from "@/lib/utils";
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
    <AdminSectionTitle icon={Calculator} tone="violet">{product.name}</AdminSectionTitle>
    <fieldset className="grid min-w-0 gap-3 rounded-xl border border-sky-200 bg-sky-50/70 px-3 pt-2 pb-3 sm:grid-cols-2">
      <legend className="px-1.5 text-sm font-bold text-sky-950">Custo por unidade</legend>
      <CurrencyInput label="Custo de compra" name="purchaseCost" cents={initial?.purchaseCost}
        onCentsChange={value => setValues(previous => ({ ...previous, purchaseCost: value ?? 0 }))} required />
      <CurrencyInput label="Frete e despesas de compra" name="purchaseFees" cents={initial?.purchaseFees}
        onCentsChange={value => setValues(previous => ({ ...previous, purchaseFees: value ?? 0 }))} />
    </fieldset>
    <fieldset className="grid min-w-0 gap-3 rounded-xl border border-violet-200 bg-violet-50/70 px-3 pt-2 pb-3 sm:grid-cols-2">
      <legend className="px-1.5 text-sm font-bold text-violet-950">Percentuais sobre o preço de venda</legend>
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
    <dl className="grid grid-cols-2 gap-2">
      <AdminMeasure label="Preço atual" value={money(product.price)} tone="sky" icon={CircleDollarSign} />
      <AdminMeasure label="Markup atual" value={markup === null ? "—" : decimal.format(markup) + "×"} tone="violet" icon={Percent} />
      <AdminMeasure label="Preço mínimo" value={result ? money(result.minimum) : "—"} tone="amber" />
      <AdminMeasure label="Preço sugerido" value={result ? money(result.suggested) : "—"} emphasis />
    </dl>
    {result && <p className="text-sm text-stone-700">Custo total de {money(result.cost)} por unidade. Markup sugerido de {decimal.format(result.multiplier)}×.</p>}
    {!result && values.purchaseCost > 0 && <Alert tone="warning">Confira os percentuais. Despesas e margem precisam somar menos de 100%.</Alert>}
    {state.error && <Alert tone="warning">{state.error}</Alert>}
    {state.saved && <Alert tone="success">Cálculo salvo.</Alert>}
    <div className="flex flex-wrap gap-2">
      <button className={adminAction} type="submit" disabled={pending || !result}>Salvar cálculo</button>
      <button className={cn(adminAction, "border-amber-300 bg-brand text-brand-dark hover:bg-amber-300")} type="submit" name="publish" value="yes"
        disabled={pending || !result || result.suggested > 99_999_999}>
        Aplicar preço ao produto
      </button>
    </div>
  </form>;
}
