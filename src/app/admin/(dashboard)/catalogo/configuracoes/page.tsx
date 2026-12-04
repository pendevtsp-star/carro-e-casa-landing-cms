
import Link from "next/link";
import { deleteCatalogZone, saveCatalogSettings } from "@/app/admin/catalog-actions";
import { AdminPage } from "@/components/admin/admin-page";
import { Alert } from "@/components/admin/alert";
import { FormCheckbox, FormInput, FormSelect } from "@/components/admin/form-input";
import { DeliveryZoneForm } from "@/components/admin/delivery-zone-form";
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
    <AdminPage title="Pagamento e entrega" saved={query.saved === "1"}>
      <div className="flex flex-wrap items-center gap-4">
        <Link href="/admin/catalogo" className="text-sm font-bold underline">Voltar ao catálogo</Link>
        <Button href="/admin/catalogo/regras" variant="secondary">Regras de desconto</Button>
      </div>
      {query.erro && <Alert tone="warning">{query.erro}</Alert>}
      <form action={saveCatalogSettings} className="grid gap-4 rounded-xl border border-neutral-200 bg-white p-5">
        <FormCheckbox label="Publicar catálogo" name="enabled" defaultChecked={settings.enabled} />
        <div className="grid items-start gap-4 xl:grid-cols-3">
          <div className="grid gap-3">
            <FormCheckbox label="Oferecer Pix" name="pixEnabled" defaultChecked={settings.pixEnabled} />
          </div>
          <div className="grid gap-3">
            <FormCheckbox label="Oferecer cartão à vista" name="cardEnabled" defaultChecked={settings.cardEnabled} />
          </div>
          <div className="grid gap-3">
            <FormCheckbox label="Oferecer cartão parcelado" name="installmentsEnabled" defaultChecked={settings.installmentsEnabled} />
            <FormSelect label="Máximo de parcelas" name="maxInstallments" defaultValue={settings.maxInstallments}
              options={Array.from({ length: maxCardInstallments - 1 }, (_, index) => ({ value: String(index + 2), label: (index + 2) + " parcelas" }))}
              help="O parcelamento usa o total do pedido, com as promoções dos produtos." />
          </div>
        </div>
        <fieldset className="grid gap-3 rounded-lg border border-neutral-200 p-4 sm:grid-cols-2">
          <legend className="px-1 font-semibold">Prazo de recebimento</legend>
          <FormInput label="Prazo de retirada" name="pickupLeadTime" defaultValue={settings.pickupLeadTime}
            placeholder="Ex. Até 1 hora após a confirmação" />
          <FormInput label="Prazo de entrega" name="deliveryLeadTime" defaultValue={settings.deliveryLeadTime}
            placeholder="Ex. Até 1 dia útil após a confirmação" />
          <p className="text-sm text-neutral-700 sm:col-span-2">Em branco, a equipe informa o prazo combinado antes de confirmar. Para frete a combinar, a equipe informa valor e prazo.</p>
        </fieldset>
        <div><Button type="submit">Salvar configurações</Button></div>
      </form>
      <section className="grid gap-4 rounded-xl border border-neutral-200 bg-white p-5">
        <h2 className="text-xl font-bold">Taxas por cidade e bairro</h2>
        <p className="text-sm text-neutral-700">A taxa vale para todo o bairro cadastrado, na cidade e UF indicadas. Use R$ 0,00 para entrega grátis.</p>
        <DeliveryZoneForm key={zones.length} />
        {zones.map(zone => (
          <details key={zone.id} className="rounded-lg border border-neutral-200 p-4">
            <summary className="cursor-pointer font-semibold">{zone.city}/{zone.state} · {zone.district} · {money(zone.fee)}</summary>
            <div className="mt-4"><DeliveryZoneForm zone={zone} /></div>
            <form action={deleteCatalogZone} className="mt-3">
              <input type="hidden" name="id" value={zone.id} />
              <button type="submit" className="text-sm text-red-800 underline">Remover taxa</button>
            </form>
          </details>
        ))}
      </section>
    </AdminPage>
  );
}
