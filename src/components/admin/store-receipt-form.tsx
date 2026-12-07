"use client";

import { Building2, ReceiptText } from "lucide-react";
import { useActionState } from "react";
import { saveReceiptSettingsAction } from "@/app/admin/store-actions";
import { Notification } from "@/components/admin/toast";
import { adminPanel } from "@/components/admin/admin-controls";
import { FormCheckbox, FormInput, FormSelect, FormTextarea } from "@/components/admin/form-input";
import { Button } from "@/components/ui/button";

type Settings = {
  name: string; taxNumber: string; address: string; phone: string; footer: string;
  paperWidth: number; showCode: boolean; showSeller: boolean;
};

export function StoreReceiptForm({ settings }: { settings: Settings }) {
  const [state, action, saving] = useActionState(saveReceiptSettingsAction, {});
  return <form action={action} className={adminPanel}>
    <fieldset className="grid min-w-0 gap-3 rounded-xl border border-sky-200 bg-sky-50/70 px-3 pt-2 pb-3 sm:grid-cols-2 sm:px-4">
      <legend className="px-2 text-sm font-bold text-sky-950"><span className="inline-flex items-center gap-1.5"><Building2 className="size-4" aria-hidden /> Dados da empresa</span></legend>
      <FormInput label="Nome no comprovante" name="name" defaultValue={settings.name} maxLength={100} required />
      <FormInput label="CNPJ" name="taxNumber" defaultValue={settings.taxNumber} maxLength={30} />
      <FormInput label="Endereço" name="address" defaultValue={settings.address} maxLength={250} />
      <FormInput label="Telefone" name="phone" defaultValue={settings.phone} maxLength={45} />
    </fieldset>
    <fieldset className="grid min-w-0 gap-3 rounded-xl border border-amber-200 bg-amber-50/70 px-3 pt-2 pb-3 sm:grid-cols-2 sm:px-4">
      <legend className="px-2 text-sm font-bold text-amber-950"><span className="inline-flex items-center gap-1.5"><ReceiptText className="size-4" aria-hidden /> Formato</span></legend>
      <FormSelect label="Papel da impressora térmica" name="paperWidth" defaultValue={String(settings.paperWidth)}
        options={[{ value: "58", label: "Bobina de 58 mm" }, { value: "80", label: "Bobina de 80 mm" }]} />
      <div className="grid gap-2 self-end">
        <FormCheckbox label="Mostrar código do produto" name="showCode" defaultChecked={settings.showCode} />
        <FormCheckbox label="Mostrar quem fez a venda" name="showSeller" defaultChecked={settings.showSeller} />
      </div>
      <FormTextarea name="footer" label="Mensagem no rodapé" rows={2} defaultValue={settings.footer} className="sm:col-span-2" />
    </fieldset>
    <Notification message={state.error} tone="error" trigger={state} />
    <Notification message={state.saved ? "Modelo de impressão salvo." : null} tone="success" trigger={state} />
    <Button type="submit" className="w-fit" disabled={saving}>{saving ? "Salvando…" : "Salvar modelo"}</Button>
  </form>;
}
