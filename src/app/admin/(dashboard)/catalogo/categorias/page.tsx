import Link from "next/link";
import { saveCatalogCategory } from "@/app/admin/catalog-actions";
import { AdminPage } from "@/components/admin/admin-page";
import { Alert } from "@/components/admin/alert";
import { CatalogCategoryConfirmation } from "@/components/admin/catalog-category-confirmation";
import { CatalogCategoryEditor } from "@/components/admin/catalog-category-editor";
import { FormInput } from "@/components/admin/form-input";
import { Button } from "@/components/ui/button";
import { requireCapability } from "@/lib/admin-auth";
import { uncategorized } from "@/lib/catalog";
import { catalogCategoryGroups, catalogCategoryNames } from "@/lib/catalog-data";

const catalog = "/admin/catalogo";

export default async function CatalogCategoriesPage({ searchParams }: {
  searchParams: Promise<{ erro?: string; saved?: string }>;
}) {
  await requireCapability("manageCatalog");
  const [query, names, groups] = await Promise.all([searchParams, catalogCategoryNames(), catalogCategoryGroups()]);
  const categories = new Map(names.map(name => [name, { total: 0, published: 0 }]));
  for (const group of groups) {
    const count = categories.get(group.category);
    if (!count) continue;
    count.total += group._count._all;
    if (group.active) count.published += group._count._all;
  }

  return (
    <AdminPage title="Categorias do catálogo" saved={query.saved === "1"}>
      <div className="flex flex-wrap items-center gap-4">
        <Link href={catalog} className="text-sm font-bold underline">Voltar ao catálogo</Link>
        <Button href={catalog + "/regras"} variant="secondary">Regras de desconto</Button>
      </div>
      {query.erro && <Alert tone="warning">{query.erro}</Alert>}
      <form action={saveCatalogCategory}
        className="grid gap-4 rounded-xl border border-neutral-200 bg-white p-4 sm:p-6">
        <h2 className="text-lg font-bold">Nova categoria</h2>
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-44 flex-1">
            <FormInput label="Nome da categoria" name="name" maxLength={60} required />
          </div>
          <Button type="submit">Criar categoria</Button>
        </div>
      </form>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {[...categories].map(([name, count]) => (
          <li key={name} className="flex flex-col gap-3 rounded-lg border border-neutral-200 bg-white p-4">
            <div>
              <Link href={{ pathname: catalog, query: { categoria: name } }} className="break-words font-bold underline">{name}</Link>
              <p className="mt-1 text-sm text-neutral-700">{count.total} no cadastro · {count.published} no catálogo público</p>
            </div>
            {name === uncategorized && <p className="text-sm text-neutral-700">Categoria fixa para itens sem classificação.</p>}
            <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm font-semibold">
              {name !== uncategorized && <>
                <CatalogCategoryEditor name={name} />
                <CatalogCategoryConfirmation name={name} count={count.total} />
              </>}
              <Link className="underline" aria-label={"Regras de " + name}
                href={{ pathname: catalog + "/regras", query: { categoria: name }, hash: "regras-categoria" }}>Regras</Link>
            </div>
          </li>
        ))}
      </ul>
    </AdminPage>
  );
}
