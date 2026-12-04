import { deleteFaqItem, saveFaqItem } from "@/app/admin/actions";
import { AdminPage, AdminRecord } from "@/components/admin/admin-page";
import { adminDangerAction, adminPanel } from "@/components/admin/admin-controls";
import { FormCheckbox, FormInput, FormTextarea } from "@/components/admin/form-input";
import { Button } from "@/components/ui/button";
import { requireCapability } from "@/lib/admin-auth";
import { getFaqItems } from "@/lib/content";

type PageProps = {
  searchParams: Promise<{ saved?: string }>;
};

function FaqForm({ item }: { item?: Awaited<ReturnType<typeof getFaqItems>>[number] }) {
  return (
    <form action={saveFaqItem} className="grid gap-4">
      {item ? <input type="hidden" name="id" value={item.id} /> : null}
      <div className="grid gap-4 md:grid-cols-[1fr_160px]">
        <FormInput label="Pergunta" name="question" defaultValue={item?.question} required />
        <FormInput label="Ordem" name="order" type="number" defaultValue={item?.order ?? 0} required />
      </div>
      <FormTextarea label="Resposta" name="answer" defaultValue={item?.answer} rows={4} required />
      <FormCheckbox label="Ativa" name="isActive" defaultChecked={item?.isActive ?? true} />
      <Button type="submit" className="w-fit">{item ? "Salvar pergunta" : "Criar pergunta"}</Button>
    </form>
  );
}

export default async function FaqAdminPage({ searchParams }: PageProps) {
  await requireCapability("manageContent");
  const [params, items] = await Promise.all([searchParams, getFaqItems(false)]);

  return (
    <AdminPage
      title="Perguntas frequentes"
      description="Gerencie as perguntas frequentes da home e da página completa."
      saved={params.saved === "1"}
    >
      <section className={adminPanel}>
        <h2 className="text-lg font-semibold text-brand-dark">Nova pergunta</h2>
        <FaqForm />
      </section>
      <div className="grid gap-4">
        {items.map((item) => (
          <AdminRecord key={item.id} title={item.question} meta={item.isActive ? "Ativa" : "Oculta"}>
            <FaqForm item={item} />
            <form action={deleteFaqItem}>
              <input type="hidden" name="id" value={item.id} />
              <button type="submit" className={adminDangerAction}>
                Excluir pergunta
              </button>
            </form>
          </AdminRecord>
        ))}
      </div>
    </AdminPage>
  );
}
