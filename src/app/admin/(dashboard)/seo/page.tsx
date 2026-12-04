import { updateSeoSetting } from "@/app/admin/actions";
import { AdminPage, AdminRecord } from "@/components/admin/admin-page";
import { FormInput, FormTextarea } from "@/components/admin/form-input";
import { Button } from "@/components/ui/button";
import { requireCapability } from "@/lib/admin-auth";
import { getSeoSetting } from "@/lib/content";

type PageProps = {
  searchParams: Promise<{ saved?: string }>;
};

const pages = [
  ["home", "Página inicial"],
  ["faq", "Perguntas frequentes"],
  ["termos-de-uso", "Termos de Uso"],
  ["privacidade", "Privacidade"],
];

function SeoForm({
  setting,
}: {
  setting: Awaited<ReturnType<typeof getSeoSetting>>;
}) {
  return (
    <form action={updateSeoSetting} className="grid gap-4">
      <input type="hidden" name="page" value={setting.page} />
      <FormInput label="Título SEO" name="title" defaultValue={setting.title} required />
      <FormTextarea label="Descrição SEO" name="description" defaultValue={setting.description} rows={3} required />
      <FormInput label="Palavras-chave" name="keywords" defaultValue={setting.keywords} />
      <FormInput label="Imagem Open Graph" name="ogImageUrl" defaultValue={setting.ogImageUrl} />
      <Button type="submit" className="w-fit">Salvar SEO</Button>
    </form>
  );
}

export default async function SeoPage({ searchParams }: PageProps) {
  await requireCapability("manageSite");
  const params = await searchParams;
  const settings = await Promise.all(pages.map(([page]) => getSeoSetting(page)));

  return (
    <AdminPage
      title="SEO"
      description="Configure títulos, descrições, palavras-chave e imagem social das páginas."
      saved={params.saved === "1"}
    >
      <div className="grid gap-6">
        {settings.map((setting, index) => (
          <AdminRecord key={setting.page} title={pages[index][1]}>
            <SeoForm setting={setting} />
          </AdminRecord>
        ))}
      </div>
    </AdminPage>
  );
}
