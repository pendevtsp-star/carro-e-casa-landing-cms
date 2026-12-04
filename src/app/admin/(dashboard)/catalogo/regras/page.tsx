import Link from "next/link";
import { CreditCard, ListTree, Percent, QrCode } from "lucide-react";
import { saveCategoryCatalogDiscountRules, saveGlobalCatalogDiscountRules } from "@/app/admin/catalog-actions";
import { AdminPage } from "@/components/admin/admin-page";
import { adminAction, adminPanel } from "@/components/admin/admin-controls";
import { Alert } from "@/components/admin/alert";
import { FormCheckbox, FormInput, FormSelect } from "@/components/admin/form-input";
import { Button } from "@/components/ui/button";
import { requireCapability } from "@/lib/admin-auth";
import { catalogCategoryNames, catalogSettings } from "@/lib/catalog-data";
import { prisma } from "@/lib/prisma";

const page = "/admin/catalogo/regras";

function percent(rate: number | null) {
  return rate === null ? "" : (rate / 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 });
}

function PromotionStackField({ value, inherit }: { value: boolean | null; inherit: string }) {
  return <FormSelect name="paymentPromotionStack" label="Combinar desconto com promoções"
    defaultValue={value === null ? "inherit" : value ? "yes" : "no"}
    options={[
      { value: "inherit", label: inherit },
      { value: "yes", label: "Aplicar desconto sobre o preço promocional" },
      { value: "no", label: "Aplicar desconto só em itens sem promoção" },
    ]} />;
}

export default async function CatalogDiscountRules({ searchParams }: {
  searchParams: Promise<{ categoria?: string; erro?: string; saved?: string }>;
}) {
  await requireCapability("manageCatalog");
  const [query, settings, names] = await Promise.all([searchParams, catalogSettings(), catalogCategoryNames()]);
  const selected = names.find(name => name === query.categoria);
  const category = selected ? await prisma.catalogCategory.findUnique({ where: { name: selected } }) : null;

  return (
    <AdminPage title="Regras de desconto" description="Defina descontos por forma de pagamento para a loja ou para uma categoria." saved={query.saved === "1"} actions={<>
      <Link href="#regra-geral" className={adminAction}><Percent className="size-4" aria-hidden /> Regra geral</Link>
      <Link href="#regras-categoria" className={adminAction}><ListTree className="size-4" aria-hidden /> Por categoria</Link>
    </>}>
      {query.erro && <Alert tone="warning">{query.erro}</Alert>}
      <form id="regra-geral" action={saveGlobalCatalogDiscountRules} className={adminPanel + " scroll-mt-24"}>
        <h2 className="flex items-center gap-2 text-lg font-bold"><Percent className="size-5 text-amber-800" aria-hidden /> Regra geral da loja</h2>
        <p className="text-sm text-neutral-700">
          A regra da categoria tem prioridade. Para os demais itens, aplique o desconto ao catálogo inteiro ou aos produtos marcados individualmente.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid content-start gap-3 rounded-xl border border-line bg-brand/10 p-4">
            <h3 className="flex items-center gap-2 font-semibold"><QrCode className="size-4" aria-hidden /> Pix</h3>
            <FormInput label="Desconto Pix (%)" name="pixRate" defaultValue={percent(settings.pixRate)} required />
            <FormCheckbox label="Aplicar a todos os itens no Pix" name="pixAllProducts" defaultChecked={settings.pixAllProducts} />
          </div>
          <div className="grid content-start gap-3 rounded-xl border border-line bg-brand/10 p-4">
            <h3 className="flex items-center gap-2 font-semibold"><CreditCard className="size-4" aria-hidden /> Cartão à vista</h3>
            <FormInput label="Desconto cartão à vista (%)" name="cardRate" defaultValue={percent(settings.cardRate)} required />
            <FormCheckbox label="Aplicar a todos os itens no cartão à vista" name="cardAllProducts" defaultChecked={settings.cardAllProducts} />
          </div>
        </div>
        <PromotionStackField value={settings.paymentPromotionStack} inherit="Seguir a configuração de cada produto" />
        <div><Button type="submit">Salvar regra geral</Button></div>
      </form>
      <section id="regras-categoria" className={adminPanel + " scroll-mt-24"}>
        <h2 className="flex items-center gap-2 text-lg font-bold"><ListTree className="size-5 text-amber-800" aria-hidden /> Regra por categoria</h2>
        <form key={selected ?? ""} action={page + "#regras-categoria"} className="flex flex-wrap items-end gap-3">
          <div className="min-w-44 flex-1">
            <FormSelect name="categoria" label="Categoria" defaultValue={selected ?? ""} required
              options={[{ value: "", label: "Selecione a categoria" }, ...names.map(name => ({ value: name, label: name }))]} />
          </div>
          <Button type="submit" variant="secondary">Abrir regras</Button>
        </form>
        {category && (
          <form key={category.name} action={saveCategoryCatalogDiscountRules} className="grid gap-4 border-t border-neutral-200 pt-4">
            <input type="hidden" name="category" value={category.name} />
            <h3 className="w-fit break-words rounded-lg bg-brand/20 px-3 py-2 font-bold">{category.name}</h3>
            <p className="text-sm text-neutral-700">
              A regra vale para todos os produtos e combos cadastrados nesta categoria, inclusive os que entrarem depois. Deixe o percentual em branco para seguir a regra geral ou use 0 para desativar o desconto.
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormInput label="Desconto Pix da categoria (%)" name="pixRate" defaultValue={percent(category.pixRate)} placeholder="Seguir a regra geral" />
              <FormInput label="Desconto cartão à vista da categoria (%)" name="cardRate" defaultValue={percent(category.cardRate)} placeholder="Seguir a regra geral" />
            </div>
            <PromotionStackField value={category.paymentPromotionStack} inherit="Seguir a regra geral" />
            <div><Button type="submit">Salvar regra da categoria</Button></div>
          </form>
        )}
      </section>
    </AdminPage>
  );
}
