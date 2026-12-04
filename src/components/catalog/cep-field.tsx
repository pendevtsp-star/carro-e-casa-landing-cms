
"use client";

import { Search } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import type { DeliveryRegion } from "@/lib/catalog";

type CepAddress = DeliveryRegion & { street: string };
const formatCep = (value: string) => {
  const digits = value.replace(/\D/g, "").slice(0, 8);
  return digits.length > 5 ? digits.slice(0, 5) + "-" + digits.slice(5) : digits;
};

export function CepField({ value, onChange, onAddress, onLookup, label = "CEP", hint }: {
  value: string;
  onChange: (value: string) => void;
  onAddress: (address: CepAddress) => void;
  onLookup: (pending: boolean) => void;
  label?: string;
  hint: string;
}) {
  const request = useRef<AbortController | null>(null);
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(false);
  const statusId = useId();

  useEffect(() => () => request.current?.abort(), []);

  function updateLoading(pending: boolean) {
    setLoading(pending);
    onLookup(pending);
  }

  async function lookup(value: string) {
    request.current?.abort();
    const cep = value.replace(/\D/g, "");
    if (cep.length !== 8) {
      updateLoading(false);
      setStatus("Informe um CEP de oito dígitos para buscar.");
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    updateLoading(true);
    setStatus("Buscando CEP…");
    try {
      const response = await fetch("/api/catalogo/cep/" + cep, { signal: controller.signal });
      const data: CepAddress | { error: string } = await response.json();
      if (controller.signal.aborted) return;
      if ("error" in data) {
        setStatus(data.error);
        return;
      }
      if (!response.ok) throw new Error("Consulta de CEP indisponível");
      onAddress(data);
      setStatus(data.district ? "CEP encontrado. Confira os dados preenchidos." : "CEP encontrado. Informe o bairro manualmente.");
    } catch {
      if (!controller.signal.aborted) setStatus("A consulta falhou. Preencha os campos manualmente.");
    } finally {
      if (!controller.signal.aborted) updateLoading(false);
    }
  }

  return (
    <div className="grid gap-2">
      <div className="flex items-end gap-2">
        <label className="grid min-w-0 flex-1 gap-1 text-sm font-semibold">
          {label}
          <input
            className="h-11 w-full rounded-md border border-neutral-300 bg-white px-3 font-normal text-brand-dark"
            name="cep" inputMode="numeric" autoComplete="postal-code" aria-describedby={statusId}
            placeholder="00000-000" value={value}
            onChange={event => {
              const cep = formatCep(event.target.value);
              onChange(cep);
              if (cep.length === 9) {
                void lookup(cep);
              } else {
                request.current?.abort();
                updateLoading(false);
                setStatus("");
              }
            }} />
        </label>
        <button type="button" className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-md border border-neutral-300 px-3 text-sm font-semibold disabled:opacity-60"
          onClick={() => void lookup(value)} disabled={loading}><Search size={15} aria-hidden /> Buscar CEP</button>
      </div>
      <p id={statusId} role="status" className="text-sm text-neutral-700">{status || hint}</p>
    </div>
  );
}
