import { Search, Truck } from "lucide-react";
import { saveSupplierAction } from "@/app/admin/finance-actions";
import { adminPanel } from "@/components/admin/admin-controls";
import { AdminPage, AdminRecord } from "@/components/admin/admin-page";
import { AdminSectionTitle } from "@/components/admin/admin-visual";
import { FinanceOperationForm, FinanceSubmit } from "@/components/admin/finance-operation-form";
import { FormCheckbox, FormInput } from "@/components/admin/form-input";
import { Button } from "@/components/ui/button";
import type { StoreSupplier } from "@/generated/prisma/client";
import { requireCapability } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import { purchasesPath, suppliersPath } from "@/lib/store-finance";

function SupplierForm({ supplier }: { supplier?: StoreSupplier }) {
  return <FinanceOperationForm action={saveSupplierAction}>
    {supplier && <input type="hidden" name="id" value={supplier.id} />}
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      <FormInput label="Nome ou razão social" name="name" defaultValue={supplier?.name} minLength={2} maxLength={150} required />
      <FormInput label="CPF ou CNPJ (opcional)" name="taxId" defaultValue={supplier?.taxId} maxLength={30} />
      <FormInput label="Pessoa de contato" name="contact" defaultValue={supplier?.contact} maxLength={120} />
      <FormInput label="Telefone com DDD" name="phone" defaultValue={supplier?.phone} type="tel" maxLength={30} />
      <FormInput label="E-mail" name="email" defaultValue={supplier?.email} type="email" maxLength={254} />
    </div>
    <FormCheckbox label="Fornecedor ativo" name="active" defaultChecked={supplier?.active ?? true} />
    <FinanceSubmit>{supplier ? "Salvar fornecedor" : "Cadastrar fornecedor"}</FinanceSubmit>
  </FinanceOperationForm>;
}

export default async function SuppliersPage({ searchParams }: { searchParams: Promise<{ busca?: string; pagina?: string }> }) {
  await requireCapability("manageStore");
  const query = await searchParams;
  const term = typeof query.busca === "string" ? query.busca.trim().slice(0, 120) : "";
  const tax = term.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const where = term ? { OR: [{ name: { contains: term, mode: "insensitive" as const } },
    ...(tax ? [{ taxId: { contains: tax } }] : [])] } : {};
  const count = await prisma.storeSupplier.count({ where });
  const pages = Math.max(1, Math.ceil(count / 20));
  const page = typeof query.pagina === "string" && /^[1-9]\d{0,5}$/.test(query.pagina) ? Math.min(Number(query.pagina), pages) : 1;
  const suppliers = await prisma.storeSupplier.findMany({ where, orderBy: [{ name: "asc" }, { id: "asc" }], take: 20, skip: (page - 1) * 20 });
  const href = (n: number) => suppliersPath + "?" + new URLSearchParams({ busca: term, pagina: String(n) });

  return <AdminPage title="Fornecedores" appearance={{ tone: "sky", icon: Truck }}
    description="Cadastre os dados da empresa e o contato que sua equipe usa para comprar."
    actions={<Button href={purchasesPath} variant="secondary">Ver pedidos de compra</Button>}>
    <section className={adminPanel}>
      <AdminSectionTitle tone="sky" icon={Truck}>Novo fornecedor</AdminSectionTitle>
      <SupplierForm />
    </section>
    <section className={adminPanel}>
      <AdminSectionTitle tone="sky" icon={Search}>Fornecedores cadastrados</AdminSectionTitle>
      <form action={suppliersPath} className="flex flex-wrap items-end gap-2">
        <FormInput label="Nome, CPF ou CNPJ" name="busca" defaultValue={term} className="min-w-0 flex-1 basis-52" />
        <Button type="submit" variant="secondary" className="h-11"><Search className="size-4" aria-hidden /> Buscar</Button>
        {term && <Button href={suppliersPath} variant="secondary" className="h-11">Limpar</Button>}
      </form>
      {!suppliers.length && <p className="text-sm text-stone-700">Nenhum fornecedor neste recorte.</p>}
      {suppliers.map(supplier => <AdminRecord key={supplier.id} title={supplier.name} tone={supplier.active ? "sky" : "stone"}
        meta={[supplier.active ? "Ativo" : "Inativo", supplier.taxId].filter(Boolean).join(" · ")}>
        <SupplierForm key={supplier.updatedAt.toISOString()} supplier={supplier} />
      </AdminRecord>)}
      <nav className="flex flex-wrap items-center justify-between gap-2 text-sm" aria-label="Páginas de fornecedores">
        <span>{count} fornecedores · Página {page} de {pages}</span>
        <div className="flex gap-2">
          {page > 1 && <Button href={href(page - 1)} variant="secondary">Anterior</Button>}
          {page < pages && <Button href={href(page + 1)} variant="secondary">Próxima</Button>}
        </div>
      </nav>
    </section>
  </AdminPage>;
}
