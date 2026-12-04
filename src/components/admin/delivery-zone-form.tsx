
"use client";

import { MapPin } from "lucide-react";
import { useState } from "react";
import { saveCatalogZone } from "@/app/admin/catalog-actions";
import { adminAction } from "@/components/admin/admin-controls";
import { CepField } from "@/components/catalog/cep-field";
import { CurrencyInput } from "@/components/catalog/currency-input";
import { Button } from "@/components/ui/button";
import { brazilStates, regionMapUrl, type DeliveryZone } from "@/lib/catalog";

const control = "h-11 min-w-0 rounded-md border border-neutral-300 bg-white px-3 font-normal text-brand-dark";
const label = "grid content-start gap-2 self-start text-sm font-semibold";

export function DeliveryZoneForm({ zone }: { zone?: DeliveryZone }) {
  const [cep, setCep] = useState("");
  const [region, setRegion] = useState({ city: zone?.city ?? "", district: zone?.district ?? "", state: zone?.state ?? "AL" });
  const [loading, setLoading] = useState(false);
  const hasRegion = Boolean(region.city.trim() && region.district.trim() && region.state);

  return (
    <form action={saveCatalogZone} className="grid gap-4">
      {zone && <input type="hidden" name="id" value={zone.id} />}
      <div className="rounded-lg border border-line bg-background p-3">
        <div className="max-w-sm">
          <CepField value={cep} onChange={setCep} onAddress={({ city, district, state }) => setRegion({ city, district, state })}
            onLookup={setLoading} label="CEP de referência" hint="Use um CEP do bairro para preencher a região, ou informe os dados manualmente." />
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[1fr_1fr_5rem_1fr]">
        <label className={label}>Cidade
          <input className={control} name="city" required maxLength={60} value={region.city}
            onChange={event => setRegion({ ...region, city: event.target.value })} />
        </label>
        <label className={label}>Bairro
          <input className={control} name="district" required maxLength={60} value={region.district}
            onChange={event => setRegion({ ...region, district: event.target.value })} />
        </label>
        <label className={label}>UF
          <select className={control} name="state" required value={region.state}
            onChange={event => setRegion({ ...region, state: event.target.value })}>
            {brazilStates.map(state => <option key={state}>{state}</option>)}
          </select>
        </label>
        <CurrencyInput label="Taxa de entrega" name="fee" cents={zone?.fee} required />
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" variant={zone ? "secondary" : "primary"} disabled={loading || !hasRegion}>
          {zone ? "Salvar região" : "Adicionar região"}
        </Button>
        {hasRegion && <a className={adminAction}
          href={regionMapUrl(region)} target="_blank" rel="noopener noreferrer">
          <MapPin size={16} aria-hidden /> Ver região no mapa
        </a>}
      </div>
    </form>
  );
}
