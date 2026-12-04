import { deleteBrand, saveBrand } from "@/app/admin/actions";
import { AdminPage, AdminRecord } from "@/components/admin/admin-page";
import { adminDangerAction, adminPanel } from "@/components/admin/admin-controls";
import { FormCheckbox, FormFile, FormInput, FormTextarea } from "@/components/admin/form-input";
import { Button } from "@/components/ui/button";
import { requireCapability } from "@/lib/admin-auth";
import { getBrands } from "@/lib/content";
import Image from "next/image";

type PageProps = {
  searchParams: Promise<{ saved?: string }>;
};

function BrandForm({ brand }: { brand?: Awaited<ReturnType<typeof getBrands>>[number] }) {
  const needsDarkLogoSurface = brand?.name.toLowerCase() === "vonixx";

  return (
    <form action={saveBrand} className="grid gap-4">
      {brand?.logoUrl ? (
        <div
          className={[
            "relative h-16 w-48 rounded-md border border-brand-dark/10",
            needsDarkLogoSurface ? "bg-brand-dark" : "bg-white",
          ].join(" ")}
        >
          <Image
            src={brand.logoUrl}
            alt={`Logo ${brand.name}`}
            fill
            sizes="192px"
            className={["object-contain", needsDarkLogoSurface ? "p-3" : "p-2"].join(" ")}
          />
        </div>
      ) : null}
      {brand ? <input type="hidden" name="id" value={brand.id} /> : null}
      <div className="grid gap-4 md:grid-cols-2">
        <FormInput label="Nome" name="name" defaultValue={brand?.name} required />
        <FormInput label="Ordem" name="order" type="number" defaultValue={brand?.order ?? 0} required />
        <FormFile
          label="Upload da logo"
          name="logoFile"
          help="Opcional. Se enviar um arquivo, ele substitui o link abaixo automaticamente."
        />
        <FormInput
          label="Link da logo"
          name="logoUrl"
          defaultValue={brand?.logoUrl}
          help="Use URL de mídia enviada ou deixe em branco para placeholder elegante."
        />
        <FormInput label="Link oficial" name="officialUrl" defaultValue={brand?.officialUrl} />
        <FormTextarea className="md:col-span-2" label="Descrição curta" name="description" defaultValue={brand?.description} rows={3} />
      </div>
      <FormCheckbox label="Mostrar como destaque" name="isFeatured" defaultChecked={brand?.isFeatured ?? true} />
      <Button type="submit" className="w-fit">{brand ? "Salvar marca" : "Criar marca"}</Button>
    </form>
  );
}

export default async function MarcasPage({ searchParams }: PageProps) {
  await requireCapability("manageContent");
  const [params, brands] = await Promise.all([searchParams, getBrands(false)]);

  return (
    <AdminPage
      title="Marcas"
      description="Cadastre marcas em destaque. Use placeholders quando a logo oficial ainda não tiver sido autorizada."
      saved={params.saved === "1"}
    >
      <section className={adminPanel}>
        <h2 className="text-lg font-semibold text-brand-dark">Nova marca</h2>
        <BrandForm />
      </section>
      <div className="grid gap-4">
        {brands.map((brand) => (
          <AdminRecord key={brand.id} title={brand.name} meta={brand.isFeatured ? "Em destaque" : "Sem destaque"}>
            <BrandForm brand={brand} />
            <form action={deleteBrand}>
              <input type="hidden" name="id" value={brand.id} />
              <button type="submit" className={adminDangerAction}>
                Excluir marca
              </button>
            </form>
          </AdminRecord>
        ))}
      </div>
    </AdminPage>
  );
}
