import { updateSiteSettings } from "@/app/admin/actions";
import { AdminPage } from "@/components/admin/admin-page";
import { adminPanel } from "@/components/admin/admin-controls";
import { FormInput, FormTextarea } from "@/components/admin/form-input";
import { Button } from "@/components/ui/button";
import { requireCapability } from "@/lib/admin-auth";
import { getSiteSetting } from "@/lib/content";

type PageProps = {
  searchParams: Promise<{ saved?: string }>;
};

export default async function ConfiguracoesPage({ searchParams }: PageProps) {
  await requireCapability("manageSite");
  const [params, settings] = await Promise.all([searchParams, getSiteSetting()]);

  return (
    <AdminPage
      title="Configurações do site"
      description="Dados da loja, identidade visual e contato."
      saved={params.saved === "1"}
    >
      <form action={updateSiteSettings} className="grid gap-6">
        <section className={adminPanel + " md:grid-cols-2"}>
          <h2 className="text-lg font-bold md:col-span-2">Dados da empresa</h2>
          <FormInput label="Nome comercial" name="businessName" defaultValue={settings.businessName} required />
          <FormInput label="Slogan" name="slogan" defaultValue={settings.slogan} required />
          <FormTextarea className="md:col-span-2" label="Texto institucional" name="institutionalText" defaultValue={settings.institutionalText} rows={5} required />
        </section>

        <section className={adminPanel + " md:grid-cols-2"}>
          <h2 className="text-lg font-bold md:col-span-2">Contatos e localização</h2>
          <FormInput label="WhatsApp" name="whatsappNumber" defaultValue={settings.whatsappNumber} required help="Use apenas números com DDI e DDD. Ex.: 558230287161" />
          <FormInput label="Instagram" name="instagramUrl" defaultValue={settings.instagramUrl} required />
          <FormTextarea className="md:col-span-2" label="Mensagem padrão do WhatsApp" name="whatsappMessage" defaultValue={settings.whatsappMessage} rows={3} required />
          <FormTextarea className="md:col-span-2" label="Endereço" name="address" defaultValue={settings.address} rows={3} />
          <FormInput label="Horário de funcionamento" name="openingHours" defaultValue={settings.openingHours} />
          <FormInput label="E-mail" name="email" defaultValue={settings.email} type="email" />
          <FormInput className="md:col-span-2" label="Google Maps link" name="googleMapsUrl" defaultValue={settings.googleMapsUrl} />
          <FormTextarea className="md:col-span-2" label="Google Maps embed" name="googleMapsEmbed" defaultValue={settings.googleMapsEmbed} rows={3} />
        </section>

        <section className={adminPanel + " md:grid-cols-3"}>
          <h2 className="text-lg font-bold md:col-span-3">Identidade visual</h2>
          <FormInput label="Logo principal" name="logoUrl" defaultValue={settings.logoUrl} required />
          <FormInput label="Logo alternativa" name="alternateLogoUrl" defaultValue={settings.alternateLogoUrl} />
          <FormInput label="Favicon" name="faviconUrl" defaultValue={settings.faviconUrl} />
          <FormInput label="Cor principal" name="primaryColor" defaultValue={settings.primaryColor} type="color" required />
          <FormInput label="Cor secundária" name="secondaryColor" defaultValue={settings.secondaryColor} type="color" required />
          <FormInput label="Cor de fundo" name="backgroundColor" defaultValue={settings.backgroundColor} type="color" required />
        </section>

        <Button type="submit" className="w-fit">Salvar configurações</Button>
      </form>
    </AdminPage>
  );
}
