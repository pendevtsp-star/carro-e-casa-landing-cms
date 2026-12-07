import { Search, Truck } from "lucide-react";
import { saveCarrierAction } from "@/app/admin/operations-contacts-actions";
import { AdminPage, AdminRecord } from "@/components/admin/admin-page";
import { adminPanel } from "@/components/admin/admin-controls";
import { AdminSectionTitle } from "@/components/admin/admin-visual";
import { FinanceOperationForm, FinanceSubmit } from "@/components/admin/finance-operation-form";
import { FormCheckbox, FormInput, FormSelect } from "@/components/admin/form-input";
import { Button } from "@/components/ui/button";
import type { StoreCarrier } from "@/generated/prisma/client";
import { requireCapability } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import { carriersPath } from "@/lib/store-carriers";
import { purchasesPath } from "@/lib/store-finance";

function CarrierForm({ carrier }: { carrier?: StoreCarrier }) {
  return <FinanceOperationForm action={saveCarrierAction}>
    {carrier && <>
      <input type="hidden" name="id" value={carrier.id} />
      <input type="hidden" name="version" value={carrier.updatedAt.toISOString()} />
    </>}
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      <FormInput label="Nome ou razão social" name="name" defaultValue={carrier?.name} required minLength={2} maxLength={150} />
      <FormInput label="CPF ou CNPJ (opcional)" name="taxId" defaultValue={carrier?.taxId} maxLength={30} />
      <FormInput label="Pessoa de contato" name="contact" defaultValue={carrier?.contact} maxLength={120} />
      <FormInput label="Telefone com DDD" name="phone" defaultValue={carrier?.phone} type="tel" maxLength={30} />
      <FormInput label="E-mail" name="email" defaultValue={carrier?.email} type="email" maxLength={254} />
    </div>
    <FormCheckbox label="Disponível para novas entregas e compras" name="active" defaultChecked={carrier?.active ?? true} />
    <FinanceSubmit>{carrier ? "Salvar transportadora" : "Cadastrar transportadora"}</FinanceSubmit>
  </FinanceOperationForm>;
}

export default async function CarriersPage({ searchParams }: { searchParams: Promise<{ busca?: string; estado?: string; pagina?: string }> }) {
  await requireCapability("manageStore");
  const query = await searchParams;
  const term = typeof query.busca === "string" ? query.busca.trim().slice(0, 120) : "";
  const status = query.estado === "ativas" || query.estado === "inativas" ? query.estado : "";
  const tax = term.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const where = {
    active: status ? status === "ativas" : undefined,
    ...(term ? { OR: [{ name: { contains: term, mode: "insensitive" as const } },
      ...(tax ? [{ taxId: { contains: tax } }] : [])] } : {}),
  };
  const count = await prisma.storeCarrier.count({ where });
  const pages = Math.max(1, Math.ceil(count / 20));
  const page = typeof query.pagina === "string" && /^[1-9]\d{0,5}$/.test(query.pagina) ? Math.min(Number(query.pagina), pages) : 1;
  const carriers = await prisma.storeCarrier.findMany({
    where, orderBy: [{ name: "asc" }, { id: "asc" }], take: 20, skip: (page - 1) * 20,
    include: { _count: { select: { orders: true, purchases: true } } },
  });
  const href = (n: number) => carriersPath + "?" + new URLSearchParams({ busca: term, estado: status, pagina: String(n) });
  return <AdminPage title="Transportadoras" appearance={{ tone: "sky", icon: Truck }}
    description="Cadastre os contatos que fazem o transporte nas entregas aos clientes e nas compras da loja."
    actions={<><Button href="/admin/pedidos" variant="secondary">Pedidos online</Button><Button href={purchasesPath} variant="secondary">Pedidos de compra</Button></>}>
    <section className={adminPanel + " border-sky-200"}>
      <AdminSectionTitle tone="sky" icon={Truck}>Nova transportadora</AdminSectionTitle>
      <CarrierForm />
    </section>
    <section className={adminPanel}>
      <AdminSectionTitle tone="sky" icon={Search}>Transportadoras cadastradas</AdminSectionTitle>
      <form action={carriersPath} className="flex flex-wrap items-end gap-2">
        <FormInput label="Nome, CPF ou CNPJ" name="busca" defaultValue={term} maxLength={120} className="min-w-0 flex-1 basis-44" />
        <FormSelect label="Situação" name="estado" defaultValue={status} options={[
          { value: "", label: "Todas" }, { value: "ativas", label: "Ativas" }, { value: "inativas", label: "Inativas" },
        ]} />
        <Button type="submit" variant="secondary" className="h-11">Buscar</Button>
      </form>
      {!carriers.length && <p className="text-sm text-stone-700">Nenhuma transportadora encontrada.</p>}
      {carriers.map(carrier => <AdminRecord key={carrier.id} title={carrier.name} tone={carrier.active ? "sky" : "stone"}
        meta={(carrier.active ? "Ativa" : "Inativa") + " · " + carrier._count.orders + (carrier._count.orders === 1 ? " entrega" : " entregas") +
          " · " + carrier._count.purchases + (carrier._count.purchases === 1 ? " compra" : " compras")}>
        <CarrierForm key={carrier.updatedAt.toISOString()} carrier={carrier} />
      </AdminRecord>)}
      <nav className="flex flex-wrap items-center justify-between gap-2 text-sm" aria-label="Páginas de transportadoras">
        <span>{count} transportadoras · Página {page} de {pages}</span>
        <div className="flex gap-2">
          {page > 1 && <Button href={href(page - 1)} variant="secondary">Anterior</Button>}
          {page < pages && <Button href={href(page + 1)} variant="secondary">Próxima</Button>}
        </div>
      </nav>
    </section>
  </AdminPage>;
}
