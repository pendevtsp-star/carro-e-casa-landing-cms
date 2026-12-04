import { deleteCarouselSlide, saveCarouselSlide } from "@/app/admin/actions";
import { AdminPage, AdminRecord } from "@/components/admin/admin-page";
import { adminDangerAction, adminPanel } from "@/components/admin/admin-controls";
import { FormCheckbox, FormFile, FormInput, FormTextarea } from "@/components/admin/form-input";
import { Button } from "@/components/ui/button";
import { requireCapability } from "@/lib/admin-auth";
import { getCarouselSlides } from "@/lib/content";

type PageProps = {
  searchParams: Promise<{ saved?: string }>;
};

function SlideForm({ slide }: { slide?: Awaited<ReturnType<typeof getCarouselSlides>>[number] }) {
  return (
    <form action={saveCarouselSlide} className="grid gap-4">
      {slide ? <input type="hidden" name="id" value={slide.id} /> : null}
      <div className="grid gap-4 md:grid-cols-2">
        <FormInput label="Título" name="title" defaultValue={slide?.title} required />
        <FormInput label="Ordem" name="order" type="number" defaultValue={slide?.order ?? 0} required />
        <FormTextarea className="md:col-span-2" label="Subtítulo" name="subtitle" defaultValue={slide?.subtitle} rows={3} required />
        <FormFile
          label="Upload da imagem"
          name="imageFile"
          help="Opcional. Se enviar um arquivo, ele substitui o link abaixo automaticamente."
        />
        <FormInput
          label="Link da imagem"
          name="imageUrl"
          defaultValue={slide?.imageUrl}
          help="Você ainda pode colar uma URL já enviada na biblioteca de mídia."
        />
        <FormInput label="Texto alternativo" name="imageAlt" defaultValue={slide?.imageAlt} required />
        <FormInput label="Texto do botão" name="buttonLabel" defaultValue={slide?.buttonLabel} />
        <FormInput label="Link do botão" name="buttonUrl" defaultValue={slide?.buttonUrl} />
      </div>
      <FormCheckbox label="Ativo" name="isActive" defaultChecked={slide?.isActive ?? true} />
      <div className="flex flex-wrap gap-3">
        <Button type="submit">{slide ? "Salvar slide" : "Criar slide"}</Button>
      </div>
    </form>
  );
}

export default async function CarrosselPage({ searchParams }: PageProps) {
  await requireCapability("manageMedia");
  const [params, slides] = await Promise.all([searchParams, getCarouselSlides(false)]);

  return (
    <AdminPage
      title="Banners"
      description="Gerencie banners, campanhas e destaques institucionais."
      saved={params.saved === "1"}
    >
      <section className={adminPanel}>
        <h2 className="text-lg font-semibold text-brand-dark">Novo slide</h2>
        <SlideForm />
      </section>
      <div className="grid gap-4">
        {slides.map((slide) => (
          <AdminRecord key={slide.id} title={slide.title} meta={slide.isActive ? "Publicado" : "Oculto"}>
            <SlideForm slide={slide} />
            <form action={deleteCarouselSlide}>
              <input type="hidden" name="id" value={slide.id} />
              <button type="submit" className={adminDangerAction}>
                Excluir slide
              </button>
            </form>
          </AdminRecord>
        ))}
      </div>
    </AdminPage>
  );
}
