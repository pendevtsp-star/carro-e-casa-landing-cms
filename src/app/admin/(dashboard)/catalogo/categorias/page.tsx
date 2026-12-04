import Link from "next/link";
import { ArrowUpRight, Folder, Lock, Plus, SlidersHorizontal } from "lucide-react";
import { saveCatalogCategory } from "@/app/admin/catalog-actions";
import { AdminPage } from "@/components/admin/admin-page";
import { adminAction, adminNameLink, adminPanel } from "@/components/admin/admin-controls";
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
    <AdminPage title="Categorias da loja" description="Organize o catálogo e veja quantos itens estão visíveis em cada categoria." saved={query.saved === "1"}>
      {query.erro && <Alert tone="warning">{query.erro}</Alert>}
      <form action={saveCatalogCategory}
        className={adminPanel}>
        <h2 className="text-lg font-bold">Nova categoria</h2>
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-44 flex-1">
            <FormInput label="Nome da categoria" name="name" maxLength={60} required />
          </div>
          <Button type="submit"><Plus className="size-4" aria-hidden /> Criar categoria</Button>
        </div>
      </form>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {[...categories].map(([name, count]) => (
          <li key={name} className="flex min-w-0 flex-col gap-3 rounded-xl border border-line bg-white p-4 shadow-sm">
            <div className="flex items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-brand/20"><Folder className="size-5" aria-hidden /></span>
              <div className="min-w-0">
                <h2><Link href={{ pathname: catalog, query: { categoria: name } }} className={adminNameLink}>
                  <span className="break-words">{name}</span><ArrowUpRight className="size-3.5 shrink-0 text-stone-500" aria-hidden />
                </Link></h2>
                <p className="mt-1 flex flex-wrap gap-1.5 text-xs font-medium tabular-nums">
                  <span className="rounded-full bg-stone-100 px-2 py-1 text-stone-800">{count.total.toLocaleString("pt-BR")} {count.total === 1 ? "cadastrado" : "cadastrados"}</span>
                  <span className="rounded-full bg-emerald-50 px-2 py-1 text-emerald-900">{count.published.toLocaleString("pt-BR")} {count.published === 1 ? "visível" : "visíveis"}</span>
                </p>
              </div>
            </div>
            {name === uncategorized && <p className="flex items-center gap-2 text-sm text-stone-700"><Lock className="size-4 shrink-0" aria-hidden /> Categoria fixa para itens sem classificação.</p>}
            <div className="mt-auto flex flex-wrap gap-2 border-t border-line pt-3">
              <Link className={adminAction} aria-label={"Regras de " + name}
                href={{ pathname: catalog + "/regras", query: { categoria: name }, hash: "regras-categoria" }}><SlidersHorizontal className="size-4" aria-hidden /> Regras</Link>
              {name !== uncategorized && <>
                <CatalogCategoryEditor name={name} />
                <CatalogCategoryConfirmation name={name} count={count.total} />
              </>}
            </div>
          </li>
        ))}
      </ul>
    </AdminPage>
  );
}
