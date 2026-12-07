import { randomUUID } from "node:crypto";
import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, CalendarDays, Plus, Search, Wallet } from "lucide-react";
import { newAccountAction, receiveOnlineAccountAction } from "@/app/admin/finance-actions";
import { adminAction, adminNameLink, adminPanel } from "@/components/admin/admin-controls";
import { AdminPage } from "@/components/admin/admin-page";
import { AdminBadge, AdminSectionTitle } from "@/components/admin/admin-visual";
import { FinanceOperationForm, FinanceSubmit } from "@/components/admin/finance-operation-form";
import { FormInput, FormSelect } from "@/components/admin/form-input";
import { CurrencyInput } from "@/components/catalog/currency-input";
import { Button } from "@/components/ui/button";
import type { Prisma } from "@/generated/prisma/client";
import { requireCapability } from "@/lib/admin-auth";
import { money } from "@/lib/catalog";
import { prisma } from "@/lib/prisma";
import { accountStatus, accountsPath, displayDay, reportsPath, shopToday } from "@/lib/store-finance";
import { storeDateTime } from "@/lib/store-labels";

export default async function AccountsPage({ searchParams }: { searchParams: Promise<{ tipo?: string; nota?: string; busca?: string; estado?: string; pagina?: string }> }) {
  await requireCapability("manageStore");
  const query = await searchParams;
  const receiving = query.tipo === "receber";
  const type = receiving ? "receber" : "pagar";
  const title = receiving ? "Contas a receber" : "Contas a pagar";
  const today = shopToday();
  const term = typeof query.busca === "string" ? query.busca.trim().slice(0, 120) : "";
  const state = ["abertas", "vencidas", "quitadas", "canceladas", "todas"].includes(query.estado ?? "") ? query.estado! : "abertas";
  const open = { canceledAt: null, settled: { lt: prisma.storeAccount.fields.amount } };
  const where: Prisma.StoreAccountWhereInput = {
    direction: receiving ? "RECEIVABLE" : "PAYABLE",
    ...(state === "abertas" ? open : state === "vencidas" ? { ...open, dueDate: { lt: new Date(today + "T00:00:00.000Z") } }
      : state === "quitadas" ? { canceledAt: null, settled: { equals: prisma.storeAccount.fields.amount } } : state === "canceladas" ? { canceledAt: { not: null } } : {}),
    ...(term ? { OR: [{ description: { contains: term, mode: "insensitive" } }, { counterparty: { contains: term, mode: "insensitive" } }] } : {}),
  };
  const note = !receiving && typeof query.nota === "string" && /^[A-Z0-9]{44}$/.test(query.nota) ? query.nota : null;
  const [count, contacts, receipt, online, onlineCount] = await Promise.all([
    prisma.storeAccount.count({ where }),
    receiving ? prisma.storeCustomer.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, phone: true } })
      : prisma.storeSupplier.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true, taxId: true } }),
    note ? prisma.storeGoodsReceipt.findUnique({ where: { key: note },
      select: { key: true, number: true, supplier: true, total: true, account: { select: { id: true } } } }) : null,
    receiving ? prisma.catalogOrder.findMany({
      where: { status: "CONFIRMED", paidAt: null, total: { not: null } }, take: 12, orderBy: { confirmedAt: "desc" },
      select: { id: true, code: true, confirmedAt: true, total: true },
    }) : [],
    receiving ? prisma.catalogOrder.count({ where: { status: "CONFIRMED", paidAt: null, total: { not: null } } }) : 0,
  ]);
  const pages = Math.max(1, Math.ceil(count / 20));
  const page = typeof query.pagina === "string" && /^[1-9]\d{0,5}$/.test(query.pagina) ? Math.min(Number(query.pagina), pages) : 1;
  const list = await prisma.storeAccount.findMany({
    where, orderBy: [{ dueDate: "asc" }, { id: "asc" }], take: 20, skip: (page - 1) * 20,
    select: { id: true, description: true, counterparty: true, amount: true, dueDate: true, settled: true, canceledAt: true },
  });
  const href = (n: number) => accountsPath + "?" + new URLSearchParams({ tipo: type, busca: term, estado: state, pagina: String(n) });

  return <AdminPage title={title} appearance={{ tone: receiving ? "emerald" : "indigo", icon: Wallet }}
    description={receiving ? "Acompanhe cobranças e pagamentos de clientes." : "Organize vencimentos, fornecedores e baixas de pagamentos."}
    actions={<Button href={reportsPath + "?visao=financeiro"} variant="secondary">Relatório financeiro</Button>}>
    <nav className="flex flex-wrap gap-2" aria-label="Tipo de conta">
      <Button href={accountsPath + "?tipo=pagar"} variant={receiving ? "secondary" : "dark"}><ArrowUpRight className="size-4" aria-hidden /> Contas a pagar</Button>
      <Button href={accountsPath + "?tipo=receber"} variant={receiving ? "dark" : "secondary"}><ArrowDownLeft className="size-4" aria-hidden /> Contas a receber</Button>
      <a className={adminAction} href="#nova-conta"><Plus className="size-4" aria-hidden /> Nova conta</a>
    </nav>
    <section className={adminPanel}>
      <AdminSectionTitle tone="indigo" icon={CalendarDays}>Acompanhar contas</AdminSectionTitle>
      <form action={accountsPath} className="flex flex-wrap items-end gap-2">
        <input type="hidden" name="tipo" value={type} />
        <FormInput label="Descrição ou pessoa" name="busca" defaultValue={term} className="min-w-0 flex-1 basis-48" />
        <FormSelect label="Situação" name="estado" defaultValue={state} options={[
          { value: "abertas", label: "Em aberto" }, { value: "vencidas", label: "Vencidas" }, { value: "quitadas", label: "Quitadas" },
          { value: "canceladas", label: "Canceladas" }, { value: "todas", label: "Todas" },
        ]} />
        <Button type="submit" variant="secondary" className="h-11"><Search className="size-4" aria-hidden /> Aplicar filtros</Button>
      </form>
      {!list.length && <p className="text-sm text-stone-700">Nenhuma conta neste recorte.</p>}
      {list.length > 0 && <div className="overflow-x-auto"><table className="w-full min-w-[37rem] text-left text-sm">
        <thead className="bg-indigo-50 text-indigo-950"><tr>{["Conta", "Vencimento", "Valor", "Em aberto", "Situação"].map(label => <th key={label} scope="col" className="p-2.5">{label}</th>)}</tr></thead>
        <tbody>{list.map(account => {
          const status = accountStatus(account, today);
          return <tr key={account.id} className="border-b border-indigo-100">
            <th scope="row" className="p-2.5"><Link className={adminNameLink} href={accountsPath + "/" + account.id}>{account.description}</Link><p className="text-xs font-normal text-stone-700">{account.counterparty}</p></th>
            <td className="p-2.5">{displayDay(account.dueDate)}</td><td className="p-2.5">{money(account.amount)}</td>
            <td className="p-2.5">{account.canceledAt ? "—" : money(account.amount - account.settled)}</td>
            <td className="p-2.5"><AdminBadge tone={status === "Vencida" ? "rose" : status === "Quitada" ? "emerald" : status === "Parcial" ? "amber" : "stone"}>{status}</AdminBadge></td>
          </tr>;
        })}</tbody>
      </table></div>}
      <nav className="flex flex-wrap items-center justify-between gap-2 text-sm" aria-label="Páginas de contas">
        <span>{count} contas · Página {page} de {pages}</span><div className="flex gap-2">
          {page > 1 && <Button href={href(page - 1)} variant="secondary">Anterior</Button>}
          {page < pages && <Button href={href(page + 1)} variant="secondary">Próxima</Button>}
        </div>
      </nav>
    </section>
    {receiving && <section className={adminPanel}>
      <AdminSectionTitle tone="emerald" icon={ArrowDownLeft}>Pagamentos pendentes da loja online</AdminSectionTitle>
      <p className="text-sm text-stone-700">{onlineCount} pedidos confirmados aguardam pagamento. Após receber, a baixa atualiza o próprio pedido.</p>
      {online.map(order => <details key={order.id} className="rounded-lg border border-emerald-100 bg-emerald-50 p-2.5">
        <summary className="cursor-pointer font-semibold">{order.code} · {money(order.total ?? 0)}{order.confirmedAt && " · " + storeDateTime.format(order.confirmedAt)}</summary>
        <FinanceOperationForm action={receiveOnlineAccountAction} className="mt-3 grid gap-2">
          <input type="hidden" name="orderId" value={order.id} />
          <p className="text-sm text-stone-700">Confirme depois de receber o valor integral do pedido.</p>
          <FinanceSubmit>Confirmar recebimento</FinanceSubmit>
        </FinanceOperationForm>
      </details>)}
      <Button href="/admin/pedidos?pagamento=pending" variant="secondary" className="w-fit">Ver pedidos online</Button>
    </section>}
    <section id="nova-conta" className={adminPanel + " scroll-mt-24"}>
      <AdminSectionTitle tone="indigo" icon={Plus}>Nova conta</AdminSectionTitle>
      {receipt?.account ? <Button href={accountsPath + "/" + receipt.account.id} className="w-fit">Ver conta da NF-e {receipt.number}</Button> : (
        <FinanceOperationForm action={newAccountAction}>
          <input type="hidden" name="requestId" value={randomUUID()} />
          <input type="hidden" name="direction" value={receiving ? "RECEIVABLE" : "PAYABLE"} />
          {receipt && <p className="rounded-lg bg-indigo-50 p-3 text-sm">NF-e {receipt.number} · {receipt.supplier} · {money(receipt.total)}</p>}
          {receipt && <input type="hidden" name="nota" value={receipt.key} />}
          <div className="grid gap-3 sm:grid-cols-2">
            <FormInput label="Descrição" name="description" maxLength={160} defaultValue={receipt ? "NF-e " + receipt.number : ""} required />
            {!receipt && <FormInput label={receiving ? "Nome para cliente avulso" : "Nome para fornecedor avulso"} name="counterparty" maxLength={150} />}
            {!receipt && <FormSelect label={receiving ? "Cliente cadastrado" : "Fornecedor cadastrado"} name={receiving ? "customerId" : "supplierId"}
              options={[{ value: "", label: "Avulso" }, ...contacts.map(contact => ({
                value: contact.id, label: contact.name + ("phone" in contact && contact.phone ? " · " + contact.phone : "taxId" in contact && contact.taxId ? " · " + contact.taxId : ""),
              }))]} />}
            {!receipt && <CurrencyInput label="Valor da conta" name="amount" required />}
            <FormInput label="Vencimento" name="dueDate" type="date" required />
          </div>
          <FinanceSubmit>Cadastrar conta</FinanceSubmit>
        </FinanceOperationForm>
      )}
    </section>
  </AdminPage>;
}
