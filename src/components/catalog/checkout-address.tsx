
"use client";

import { MapPin } from "lucide-react";
import type { Dispatch, SetStateAction } from "react";
import { CepField } from "@/components/catalog/cep-field";
import { brazilStates, money, regionMapUrl, type DeliveryRegion, type DeliveryZone } from "@/lib/catalog";

export type Address = DeliveryRegion & { cep: string; street: string; number: string; complement: string };
export const emptyAddress: Address = { cep: "", state: "", city: "", district: "", street: "", number: "", complement: "" };
const fieldStyle = "h-11 w-full rounded-md border border-neutral-300 bg-white px-3 font-normal text-brand-dark";

export function CheckoutAddress({ address, setAddress, zone, onLookup }: {
  address: Address;
  setAddress: Dispatch<SetStateAction<Address>>;
  zone: DeliveryZone | undefined;
  onLookup: (pending: boolean) => void;
}) {
  function changeField(name: keyof Address, value: string) {
    setAddress(current => ({ ...current, [name]: value }));
  }

  const completeRegion = Boolean(address.city.trim() && address.district.trim() && address.state);
  return (
    <div className="grid gap-3">
      <CepField value={address.cep} onChange={value => changeField("cep", value)}
        onAddress={result => setAddress(current => ({ ...current, ...result }))}
        onLookup={onLookup} hint="Se preferir, preencha o endereço manualmente." />
      <div className="grid grid-cols-[minmax(0,1fr)_5rem] gap-3">
        <label className="grid gap-1 text-sm font-semibold">Cidade
          <input className={fieldStyle} name="city" value={address.city} required maxLength={60} autoComplete="address-level2" onChange={event => changeField("city", event.target.value)} />
        </label>
        <label className="grid gap-1 text-sm font-semibold">UF
          <select className={fieldStyle} name="state" value={address.state} required autoComplete="address-level1" onChange={event => changeField("state", event.target.value)}>
            <option value="">UF</option>
            {brazilStates.map(state => <option key={state}>{state}</option>)}
          </select>
        </label>
      </div>
      <label className="grid gap-1 text-sm font-semibold">Bairro
        <input className={fieldStyle} name="district" value={address.district} required maxLength={60} onChange={event => changeField("district", event.target.value)} />
      </label>
      <div className="grid grid-cols-[minmax(0,1fr)_5.5rem] gap-3">
        <label className="grid gap-1 text-sm font-semibold">Rua
          <input className={fieldStyle} name="street" value={address.street} required maxLength={90} autoComplete="address-line1" onChange={event => changeField("street", event.target.value)} />
        </label>
        <label className="grid gap-1 text-sm font-semibold">Número
          <input className={fieldStyle} name="number" value={address.number} required maxLength={15} onChange={event => changeField("number", event.target.value)} />
        </label>
      </div>
      <label className="grid gap-1 text-sm font-semibold">Complemento (opcional)
        <input className={fieldStyle} name="complement" value={address.complement} maxLength={70} autoComplete="address-line2" onChange={event => changeField("complement", event.target.value)} />
      </label>
      {completeRegion && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 text-sm">
          <div>
            <p className="font-bold">{zone ? zone.fee === 0 ? "Entrega grátis" : "Entrega " + money(zone.fee) : "Frete a combinar"}</p>
            <p className="text-neutral-700">{address.district} · {address.city}/{address.state}</p>
          </div>
          <a href={regionMapUrl(address)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 font-semibold underline">
            <MapPin size={15} aria-hidden /> Ver bairro no mapa
          </a>
        </div>
      )}
    </div>
  );
}
