"use client";

import { useState, useTransition, type FormEvent, type RefObject } from "react";
import { Search, UserRound, X } from "lucide-react";
import { searchStoreCustomers } from "@/app/admin/store-customer-actions";
import { StoreCustomerForm, type CounterCustomer } from "@/components/admin/store-customer-form";
import { FormInput } from "@/components/admin/form-input";
import { useAdminNotification } from "@/components/admin/toast";
import { Button } from "@/components/ui/button";
import { formatPhone } from "@/lib/catalog";

export function StoreCustomerPicker({ dialog, onSelect }: { dialog: RefObject<HTMLDialogElement | null>; onSelect: (customer: CounterCustomer) => void }) {
  const [results, setResults] = useState<CounterCustomer[] | null>(null);
  const [pending, start] = useTransition();
  const notify = useAdminNotification();

  function choose(customer: CounterCustomer) {
    onSelect(customer);
    dialog.current?.close();
  }

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const term = String(new FormData(event.currentTarget).get("busca") ?? "");
    start(async () => {
      try { setResults(await searchStoreCustomers(term)); }
      catch { notify("Não foi possível buscar clientes. Tente novamente.", "error"); }
    });
  }

  return <dialog ref={dialog} aria-labelledby="counter-customer-title"
    className="m-auto max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-lg overflow-y-auto rounded-2xl border border-indigo-200 bg-white p-0 shadow-2xl backdrop:bg-black/50">
    <header className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-indigo-200 bg-indigo-50 px-4 py-3">
      <h2 id="counter-customer-title" className="flex items-center gap-2 font-bold"><UserRound className="size-5 text-indigo-800" aria-hidden /> Cliente da venda</h2>
      <button type="button" className="grid size-10 place-items-center rounded-lg hover:bg-indigo-100" aria-label="Fechar cliente" onClick={() => dialog.current?.close()}><X className="size-5" aria-hidden /></button>
    </header>
    <div className="grid gap-4 p-4">
      <form onSubmit={search} className="flex flex-wrap items-end gap-2">
        <FormInput label="Nome ou telefone" name="busca" minLength={2} maxLength={120} required className="min-w-0 flex-1 basis-40" />
        <Button type="submit" variant="secondary" className="h-11" disabled={pending}><Search className="size-4" aria-hidden /> {pending ? "Buscando…" : "Buscar"}</Button>
      </form>
      {results?.length === 0 && <p className="text-sm text-stone-700">Nenhum cliente encontrado.</p>}
      {results && results.length > 0 && <ul className="grid gap-1">{results.map(customer => <li key={customer.id}>
        <button type="button" onClick={() => choose(customer)} className="flex w-full flex-wrap justify-between gap-2 rounded-lg border border-indigo-100 bg-indigo-50 px-3 py-2 text-left text-sm hover:bg-indigo-100">
          <strong>{customer.name}</strong><span>{customer.phone ? formatPhone(customer.phone) : "Sem telefone"}</span>
        </button>
      </li>)}</ul>}
      <details className="rounded-xl border border-indigo-100 p-3">
        <summary className="cursor-pointer font-semibold text-indigo-950">Cadastrar novo cliente</summary>
        <div className="pt-3"><StoreCustomerForm onSaved={choose} /></div>
      </details>
    </div>
  </dialog>;
}
