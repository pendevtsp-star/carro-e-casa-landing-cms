
import Link from "next/link";
import { ChevronDown, Clock3, CreditCard, MapPin, Store, Trash2 } from "lucide-react";
import { deleteCatalogZone, saveCatalogSettings } from "@/app/admin/catalog-actions";
import { AdminPage } from "@/components/admin/admin-page";
import { adminAction, adminDangerAction, adminPanel } from "@/components/admin/admin-controls";
import { Alert } from "@/components/admin/alert";
import { FormCheckbox, FormInput, FormSelect } from "@/components/admin/form-input";
import { DeliveryZoneForm } from "@/components/admin/delivery-zone-form";
import { CurrencyInput } from "@/components/catalog/currency-input";
import { Button } from "@/components/ui/button";
import { requireCapability } from "@/lib/admin-auth";
import { maxCardInstallments, money } from "@/lib/catalog";
import { catalogSettings } from "@/lib/catalog-data";
import { prisma } from "@/lib/prisma";

export default async function CatalogSettingsPage({ searchParams }: { searchParams: Promise<{ erro?: string; saved?: string }> }) {
  await requireCapability("manageCatalog");
  const [query, settings, zones] = await Promise.all([
    searchParams, catalogSettings(), prisma.catalogDeliveryZone.findMany({ orderBy: [{ city: "asc" }, { district: "asc" }] }),
  ]);
  return (
    <AdminPage title="Pagamento e entrega" description="Ajuste o que aparece no checkout e configure as taxas por região." saved={query.saved === "1"} actions={<>
      <Link href="#formas-de-pagamento" className={adminAction}><CreditCard className="size-4" aria-hidden /> Pagamentos</Link>
      <Link href="#regioes-de-entrega" className={adminAction}><MapPin className="size-4" aria-hidden /> Regiões de entrega</Link>
    </>}>
      {query.erro && <Alert tone="warning">{query.erro}</Alert>}
      <form action={saveCatalogSettings} className={adminPanel}>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-brand/10 p-3 sm:p-4">
          <h2 className="flex items-center gap-2 font-bold"><Store className="size-5 text-amber-800" aria-hidden /> Loja online</h2>
          <FormCheckbox label="Publicar catálogo" name="enabled" defaultChecked={settings.enabled} />
        </div>
        <fieldset id="formas-de-pagamento" className="grid min-w-0 scroll-mt-24 gap-4 rounded-xl border border-line p-3 sm:p-4">
          <legend className="px-2 font-semibold"><span className="inline-flex items-center gap-2"><CreditCard className="size-4 text-amber-800" aria-hidden /> Formas de pagamento</span></legend>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormCheckbox label="Oferecer Pix" name="pixEnabled" defaultChecked={settings.pixEnabled} />
            <FormCheckbox label="Oferecer cartão de débito" name="debitEnabled" defaultChecked={settings.debitEnabled} />
            <FormCheckbox label="Oferecer cartão de crédito à vista" name="cardEnabled" defaultChecked={settings.cardEnabled} />
            <FormCheckbox label="Oferecer cartão de crédito parcelado" name="installmentsEnabled" defaultChecked={settings.installmentsEnabled} />
          </div>
          <div className="grid gap-3 rounded-xl border border-line bg-background p-3 sm:p-4">
            <h3 className="font-semibold">Limites do parcelamento</h3>
            <div className="grid items-start gap-3 sm:grid-cols-2">
              <FormSelect label="Máximo de parcelas" name="maxInstallments" defaultValue={settings.maxInstallments}
                options={Array.from({ length: maxCardInstallments - 1 }, (_, index) => ({ value: String(index + 2), label: (index + 2) + " parcelas" }))} />
              <CurrencyInput label="Valor mínimo por parcela" name="minimumInstallment" cents={settings.minimumInstallment} required />
            </div>
            <p className="text-sm text-neutral-700">O limite considera os descontos, o cupom e o frete, quando a taxa estiver definida.</p>
          </div>
        </fieldset>
        <fieldset className="grid min-w-0 gap-3 rounded-xl border border-line p-3 sm:grid-cols-2 sm:p-4">
          <legend className="px-2 font-semibold"><span className="inline-flex items-center gap-2"><Clock3 className="size-4 text-amber-800" aria-hidden /> Prazos de retirada e entrega</span></legend>
          <FormInput label="Prazo de retirada" name="pickupLeadTime" defaultValue={settings.pickupLeadTime}
            placeholder="Ex. Até 1 hora após a confirmação" />
          <FormInput label="Prazo de entrega" name="deliveryLeadTime" defaultValue={settings.deliveryLeadTime}
            placeholder="Ex. Até 1 dia útil após a confirmação" />
          <p className="text-sm text-neutral-700 sm:col-span-2">Em branco, a equipe informa o prazo combinado antes de confirmar. Para frete a combinar, a equipe informa valor e prazo.</p>
        </fieldset>
        <div className="border-t border-line pt-4"><Button type="submit">Salvar configurações</Button></div>
      </form>
      <section id="regioes-de-entrega" className={adminPanel + " scroll-mt-24"}>
        <h2 className="flex items-center gap-2 text-xl font-bold"><MapPin className="size-5 text-amber-800" aria-hidden /> Taxas por cidade e bairro</h2>
        <p className="text-sm text-neutral-700">A taxa vale para todo o bairro cadastrado, na cidade e UF indicadas. Use R$ 0,00 para entrega grátis.</p>
        <DeliveryZoneForm key={zones.length} />
        {zones.map(zone => (
          <details key={zone.id} className="group rounded-xl border border-line bg-white">
            <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2.5 rounded-xl px-3 py-3 hover:bg-brand/10 focus-visible:outline-2 [&::-webkit-details-marker]:hidden">
              <MapPin className="size-4 shrink-0 text-stone-600" aria-hidden />
              <span className="min-w-0 flex-1">
                <strong className="block break-words text-sm">{zone.district}</strong>
                <span className="block text-xs text-stone-600">{zone.city}/{zone.state}</span>
              </span>
              <span className="rounded-full bg-brand/15 px-2.5 py-1 text-sm font-semibold tabular-nums">{zone.fee ? money(zone.fee) : "Grátis"}</span>
              <ChevronDown className="size-4 shrink-0 group-open:rotate-180" aria-hidden />
            </summary>
            <div className="grid gap-3 border-t border-line p-3 sm:p-4">
              <DeliveryZoneForm zone={zone} />
              <form action={deleteCatalogZone}>
                <input type="hidden" name="id" value={zone.id} />
                <button type="submit" className={adminDangerAction}><Trash2 className="size-4" aria-hidden /> Remover taxa</button>
              </form>
            </div>
          </details>
        ))}
      </section>
    </AdminPage>
  );
}
