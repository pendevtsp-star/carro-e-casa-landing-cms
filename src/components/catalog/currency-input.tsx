
"use client";

import { useState } from "react";
import { money } from "@/lib/catalog";

export function CurrencyInput({ label, name, cents, required, onCentsChange }: {
  label: string;
  name: string;
  cents?: number | null;
  required?: boolean;
  onCentsChange?: (cents: number | null) => void;
}) {
  const [value, setValue] = useState(cents === null || cents === undefined ? "" : money(cents));
  return (
    <label className="grid content-start gap-2 self-start text-sm font-semibold text-brand-dark">
      {label}
      <input name={name} required={required} value={value} inputMode="decimal" placeholder="R$ 0,00"
        className="h-11 min-w-0 rounded-md border border-brand-dark/12 bg-white px-3 font-normal shadow-sm focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/25"
        onChange={event => {
          const digits = event.target.value.replace(/\D/g, "").replace(/^0+(?=\d)/, "").slice(0, 8);
          const amount = digits ? Number(digits) : null;
          setValue(amount === null ? "" : money(amount));
          onCentsChange?.(amount);
        }} />
    </label>
  );
}
