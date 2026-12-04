import { ArrowUpRight } from "lucide-react";
import { updateHero } from "@/app/admin/actions";
import { AdminPage } from "@/components/admin/admin-page";
import { adminPanel } from "@/components/admin/admin-controls";
import { FormInput, FormTextarea } from "@/components/admin/form-input";
import { Button } from "@/components/ui/button";
import { requireCapability } from "@/lib/admin-auth";
import { getHero } from "@/lib/content";

type PageProps = {
  searchParams: Promise<{ saved?: string }>;
};

export default async function AdminHomePage({ searchParams }: PageProps) {
  await requireCapability("manageContent");
  const [params, hero] = await Promise.all([searchParams, getHero()]);

  return (
    <AdminPage
      title="Página inicial"
      description="Edite o destaque principal, os botões e a imagem de entrada do site."
      saved={params.saved === "1"}
      actions={<Button href="/" variant="secondary">Ver site <ArrowUpRight className="size-4" aria-hidden /></Button>}
    >
      <form action={updateHero} className="grid gap-6">
        <section className={adminPanel}>
          <h2 className="text-lg font-bold">Texto principal</h2>
          <FormInput label="Título" name="title" defaultValue={hero.title} required />
          <FormTextarea label="Subtítulo" name="subtitle" defaultValue={hero.subtitle} rows={4} required />
        </section>

        <section className={adminPanel + " md:grid-cols-2"}>
          <h2 className="text-lg font-bold md:col-span-2">Botões de ação</h2>
          <FormInput label="Texto do botão principal" name="primaryButtonLabel" defaultValue={hero.primaryButtonLabel} required />
          <FormInput label="Link do botão principal" name="primaryButtonUrl" defaultValue={hero.primaryButtonUrl} help="Em branco usa o WhatsApp configurado." />
          <FormInput label="Texto do botão secundário" name="secondaryButtonLabel" defaultValue={hero.secondaryButtonLabel} required />
          <FormInput label="Link do botão secundário" name="secondaryButtonUrl" defaultValue={hero.secondaryButtonUrl} help="Em branco usa o Instagram configurado." />
        </section>

        <section className={adminPanel + " md:grid-cols-2"}>
          <h2 className="text-lg font-bold md:col-span-2">Imagem e destaques</h2>
          <FormInput label="Selo de destaque" name="badgeText" defaultValue={hero.badgeText} required />
          <FormInput label="Destaque de atendimento" name="highlightText" defaultValue={hero.highlightText} required />
          <FormInput className="md:col-span-2" label="Imagem principal" name="imageUrl" defaultValue={hero.imageUrl} required />
          <FormInput className="md:col-span-2" label="Texto alternativo da imagem" name="imageAlt" defaultValue={hero.imageAlt} required />
        </section>

        <Button type="submit" className="w-fit">Salvar página inicial</Button>
      </form>
    </AdminPage>
  );
}
