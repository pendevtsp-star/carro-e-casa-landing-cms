"use client";

import { useState, useTransition, type FormEvent } from "react";
import { saveStoreCustomer } from "@/app/admin/store-customer-actions";
import { FormInput } from "@/components/admin/form-input";
import { useAdminNotification } from "@/components/admin/toast";
import { Button } from "@/components/ui/button";
import { formatPhone } from "@/lib/catalog";

export type CounterCustomer = { id: string; name: string; phone: string | null };

export function StoreCustomerForm({ customer, onSaved }: { customer?: CounterCustomer & { email: string | null }; onSaved?: (value: CounterCustomer) => void }) {
  const [pending, start] = useTransition();
  const [phone, setPhone] = useState(formatPhone(customer?.phone ?? ""));
  const notify = useAdminNotification();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    start(async () => {
      try {
        const result = await saveStoreCustomer(data);
        if (result.error) notify(result.error, "error");
        if (result.customer) {
          notify(customer ? "Cliente atualizado." : "Cliente cadastrado.", "success");
          if (!customer) { form.reset(); setPhone(""); }
          onSaved?.(result.customer);
        }
      } catch { notify("Não foi possível salvar o cliente.", "error"); }
    });
  }

  return <form onSubmit={submit} className="grid gap-3">
    {customer && <input type="hidden" name="id" value={customer.id} />}
    <FormInput label="Nome" name="name" minLength={2} maxLength={120} required defaultValue={customer?.name} />
    <label className="grid gap-1.5 text-sm font-semibold">
      Telefone com DDD (opcional)
      <input type="tel" name="phone" autoComplete="tel-national" value={phone} onChange={event => setPhone(formatPhone(event.target.value))}
        minLength={14} maxLength={15} placeholder="(82) 99999-9999"
        className="h-11 min-w-0 rounded-lg border border-line bg-white px-3 font-normal" />
    </label>
    <FormInput label="E-mail (opcional)" name="email" type="email" maxLength={254} defaultValue={customer?.email} />
    <Button type="submit" className="w-fit" disabled={pending}>{pending ? "Salvando…" : customer ? "Salvar alterações" : "Cadastrar cliente"}</Button>
  </form>;
}
