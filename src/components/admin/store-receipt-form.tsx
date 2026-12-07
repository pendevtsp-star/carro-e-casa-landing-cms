"use client";

import { useActionState } from "react";
import { saveReceiptSettingsAction } from "@/app/admin/store-actions";
import { Alert } from "@/components/admin/alert";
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
    <fieldset className="grid gap-3 sm:grid-cols-2">
      <legend className="mb-2 text-lg font-bold">Dados da empresa</legend>
      <FormInput label="Nome no comprovante" name="name" defaultValue={settings.name} maxLength={100} required />
      <FormInput label="CNPJ" name="taxNumber" defaultValue={settings.taxNumber} maxLength={30} />
      <FormInput label="Endereço" name="address" defaultValue={settings.address} maxLength={250} />
      <FormInput label="Telefone" name="phone" defaultValue={settings.phone} maxLength={45} />
    </fieldset>
    <fieldset className="grid gap-3 sm:grid-cols-2">
      <legend className="mb-2 text-lg font-bold">Formato</legend>
      <FormSelect label="Papel da impressora térmica" name="paperWidth" defaultValue={String(settings.paperWidth)}
        options={[{ value: "58", label: "Bobina de 58 mm" }, { value: "80", label: "Bobina de 80 mm" }]} />
      <div className="grid gap-2 self-end">
        <FormCheckbox label="Mostrar código do produto" name="showCode" defaultChecked={settings.showCode} />
        <FormCheckbox label="Mostrar quem fez a venda" name="showSeller" defaultChecked={settings.showSeller} />
      </div>
      <FormTextarea name="footer" label="Mensagem no rodapé" rows={2} defaultValue={settings.footer} className="sm:col-span-2" />
    </fieldset>
    {state.error && <Alert tone="warning">{state.error}</Alert>}
    {state.saved && <Alert tone="success">Modelo de impressão salvo.</Alert>}
    <Button type="submit" className="w-fit" disabled={saving}>{saving ? "Salvando…" : "Salvar modelo"}</Button>
  </form>;
}
