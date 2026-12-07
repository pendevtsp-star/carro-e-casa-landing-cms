import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { CalendarDays, History, Wallet } from "lucide-react";
import { updateAccountAction } from "@/app/admin/finance-actions";
import { adminPanel } from "@/components/admin/admin-controls";
import { AdminPage } from "@/components/admin/admin-page";
import { AdminBadge, AdminMeasure, AdminSectionTitle } from "@/components/admin/admin-visual";
import { FinanceOperationForm, FinanceSubmit } from "@/components/admin/finance-operation-form";
import { FormInput, FormSelect } from "@/components/admin/form-input";
import { CurrencyInput } from "@/components/catalog/currency-input";
import { Button } from "@/components/ui/button";
import { requireCapability } from "@/lib/admin-auth";
import { money } from "@/lib/catalog";
import { prisma } from "@/lib/prisma";
import { accountStatus, accountsPath, dayValue, displayDay, settlementMethods, shopToday } from "@/lib/store-finance";
import { storeDateTime } from "@/lib/store-labels";

export default async function AccountPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  await requireCapability("manageStore");
  const { id } = await params;
  if (!/^[a-z0-9]{1,64}$/i.test(id)) notFound();
  const [{ saved }, account] = await Promise.all([searchParams,
    prisma.storeAccount.findUnique({ where: { id }, include: {
      payments: { orderBy: [{ settledOn: "desc" }, { id: "desc" }] },
      receipt: { select: { number: true, supplier: true } },
    } }),
  ]);
  if (!account) notFound();
  const incoming = account.direction === "RECEIVABLE";
  const open = !account.canceledAt && account.settled < account.amount;
  const status = accountStatus(account);
  const evidence = (operation: string) => <><input name="id" type="hidden" value={id} /><input name="operation" type="hidden" value={operation} /></>;

  return <AdminPage title={account.description} saved={saved === "1"} appearance={{ tone: incoming ? "emerald" : "indigo", icon: Wallet }}
    description={(incoming ? "A receber de " : "A pagar para ") + account.counterparty}
    actions={<Button href={accountsPath + "?tipo=" + (incoming ? "receber" : "pagar")} variant="secondary">Voltar às contas</Button>}>
    <dl className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
      <AdminMeasure label="Valor da conta" value={money(account.amount)} icon={Wallet} emphasis />
      <AdminMeasure label={incoming ? "Recebido" : "Pago"} value={money(account.settled)} tone="emerald" icon={Wallet} />
      <AdminMeasure label="Saldo em aberto" value={account.canceledAt ? "—" : money(account.amount - account.settled)} tone="indigo" icon={Wallet} />
      <AdminMeasure label="Vencimento" value={displayDay(account.dueDate)} tone={status === "Vencida" ? "rose" : "stone"} icon={CalendarDays} />
    </dl>
    <div className="flex flex-wrap gap-3 text-sm"><AdminBadge tone="indigo">{status}</AdminBadge>
      <span>{account.createdBy} · {storeDateTime.format(account.createdAt)}</span>
      {account.receipt && <span>NF-e {account.receipt.number} · {account.receipt.supplier}</span>}
      {account.cancelReason && <span>Motivo do cancelamento: {account.cancelReason}</span>}
    </div>
    {open && <section className={adminPanel + " border-emerald-200 bg-emerald-50/65"}>
      <AdminSectionTitle tone="emerald" icon={Wallet}>{incoming ? "Registrar recebimento" : "Registrar pagamento"}</AdminSectionTitle>
      <FinanceOperationForm action={updateAccountAction} key={account.settled}>
        {evidence("settle")}
        <input type="hidden" name="requestId" value={randomUUID()} />
        <div className="grid gap-3 sm:grid-cols-3">
          <CurrencyInput label="Valor da baixa" name="amount" cents={account.amount - account.settled} required />
          <FormInput label="Data da baixa" name="settledOn" type="date" defaultValue={shopToday()} max={shopToday()} required />
          <FormSelect label="Forma de pagamento" name="method" options={Object.entries(settlementMethods).map(([value, label]) => ({ value, label }))} />
        </div>
        <FinanceSubmit>Registrar baixa</FinanceSubmit>
      </FinanceOperationForm>
    </section>}
    <section className={adminPanel}>
      <AdminSectionTitle tone="sky" icon={History}>Histórico de baixas</AdminSectionTitle>
      {!account.payments.length && <p className="text-sm text-stone-700">Nenhuma baixa registrada.</p>}
      {account.payments.map(payment => <div key={payment.id} className="grid gap-2 rounded-xl border border-line p-3">
        <strong>{money(payment.amount)} · {displayDay(payment.settledOn)} · {settlementMethods[payment.method as keyof typeof settlementMethods] ?? payment.method}</strong>
        <p className="text-sm text-stone-700">Registrado por {payment.operator}</p>
        {payment.reversedAt ? <p className="text-sm text-rose-900">Estornado por {payment.reversedBy} em {storeDateTime.format(payment.reversedAt)} · {payment.reverseReason}</p> : (
          <details className="text-sm"><summary className="cursor-pointer font-semibold text-rose-800">Estornar baixa</summary>
            <FinanceOperationForm action={updateAccountAction} className="mt-3 grid max-w-md gap-2">
              {evidence("reverse")}<input name="paymentId" type="hidden" value={payment.id} />
              <FormInput label="Motivo do estorno" name="reason" maxLength={180} minLength={3} required />
              <FinanceSubmit secondary>Confirmar estorno</FinanceSubmit>
            </FinanceOperationForm>
          </details>
        )}
      </div>)}
    </section>
    {open && <section className={adminPanel}>
      <details><summary className="cursor-pointer font-semibold">Editar conta</summary>
        <FinanceOperationForm action={updateAccountAction} className="mt-3 grid max-w-lg gap-3">
          {evidence("update")}
          <FormInput label="Descrição" name="description" defaultValue={account.description} maxLength={160} required />
          <FormInput label="Vencimento" name="dueDate" type="date" defaultValue={dayValue(account.dueDate)} required />
          {!account.receiptKey && !account.settled && <CurrencyInput label="Valor da conta" name="amount" cents={account.amount} required />}
          <FinanceSubmit>Salvar alterações</FinanceSubmit>
        </FinanceOperationForm>
      </details>
      {!account.settled && <details><summary className="cursor-pointer font-semibold text-rose-800">Cancelar conta</summary>
        <FinanceOperationForm action={updateAccountAction} className="mt-3 grid max-w-lg gap-3">
          {evidence("cancel")}
          <FormInput label="Motivo do cancelamento" name="reason" maxLength={180} minLength={3} required />
          <FinanceSubmit secondary>Confirmar cancelamento</FinanceSubmit>
        </FinanceOperationForm>
      </details>}
    </section>}
  </AdminPage>;
}
