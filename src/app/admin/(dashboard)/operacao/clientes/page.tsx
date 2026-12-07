import { Search, UserRoundPlus, Users } from "lucide-react";
import { AdminPage, AdminRecord } from "@/components/admin/admin-page";
import { adminPanel } from "@/components/admin/admin-controls";
import { AdminSectionTitle } from "@/components/admin/admin-visual";
import { FormInput } from "@/components/admin/form-input";
import { StoreCustomerForm } from "@/components/admin/store-customer-form";
import { Button } from "@/components/ui/button";
import type { Prisma } from "@/generated/prisma/client";
import { requireCapability } from "@/lib/admin-auth";
import { formatPhone } from "@/lib/catalog";
import { prisma } from "@/lib/prisma";

const path = "/admin/operacao/clientes";
const pageSize = 25;

export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ busca?: string; pagina?: string }> }) {
  await requireCapability("operateCounter");
  const { busca, pagina } = await searchParams;
  const term = typeof busca === "string" ? busca.trim().slice(0, 120) : "";
  const digits = term.replace(/\D/g, "");
  const where: Prisma.StoreCustomerWhereInput = term ? {
    OR: [
      { name: { contains: term, mode: "insensitive" } },
      ...(digits ? [{ phone: { contains: digits } }, { taxId: { contains: digits } }, { hiperCode: digits }] : []),
    ],
  } : {};
  const total = await prisma.storeCustomer.count({ where });
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const page = typeof pagina === "string" && /^[1-9]\d{0,5}$/.test(pagina) ? Math.min(Number(pagina), pages) : 1;
  const customers = await prisma.storeCustomer.findMany({
    where, orderBy: [{ name: "asc" }, { id: "asc" }], take: pageSize, skip: (page - 1) * pageSize,
    select: { id: true, name: true, phone: true, email: true, active: true, hiperCode: true, _count: { select: { sales: true } } },
  });
  const link = (next: number) => path + "?" + new URLSearchParams({ busca: term, pagina: String(next) });
  return <AdminPage title="Clientes do balcão" appearance={{ tone: "indigo", icon: Users }}
    description="Cadastre e encontre clientes para identificar compras no balcão."
    actions={<Button href="/admin/operacao/balcao" variant="secondary">Voltar ao balcão</Button>}>
    <section className={adminPanel + " border-indigo-200"}>
      <AdminSectionTitle icon={UserRoundPlus} tone="indigo">Novo cliente</AdminSectionTitle>
      <div className="max-w-lg"><StoreCustomerForm /></div>
    </section>
    <section className={adminPanel}>
      <AdminSectionTitle icon={Users} tone="indigo">Clientes cadastrados</AdminSectionTitle>
      <form className="flex flex-wrap items-end gap-2" action={path}>
        <FormInput label="Nome, telefone, documento ou código Hiper" name="busca" defaultValue={term} maxLength={120} className="min-w-0 flex-1 basis-44" />
        <Button type="submit" variant="secondary" className="h-11"><Search className="size-4" aria-hidden /> Buscar</Button>
        {term && <Button href={path} variant="secondary" className="h-11">Limpar</Button>}
      </form>
      {!customers.length && <p className="text-sm text-stone-700">Nenhum cliente encontrado.</p>}
      <div className="grid gap-2">{customers.map(customer => <AdminRecord key={customer.id} title={customer.name} tone="indigo"
        meta={[
          customer.phone ? formatPhone(customer.phone) : "Sem telefone", customer.hiperCode && "Hiper " + customer.hiperCode,
          !customer.active && "Inativo", customer._count.sales + (customer._count.sales === 1 ? " venda" : " vendas"),
        ].filter(Boolean).join(" · ")}>
        <div className="max-w-lg"><StoreCustomerForm key={customer.name + customer.phone + customer.email} customer={customer} /></div>
      </AdminRecord>)}</div>
      <nav className="flex flex-wrap items-center justify-between gap-2 text-sm" aria-label="Páginas de clientes">
        <span>{total} clientes · Página {page} de {pages}</span>
        <div className="flex gap-2">
          {page > 1 && <Button href={link(page - 1)} variant="secondary">Anterior</Button>}
          {page < pages && <Button href={link(page + 1)} variant="secondary">Próxima</Button>}
        </div>
      </nav>
    </section>
  </AdminPage>;
}
