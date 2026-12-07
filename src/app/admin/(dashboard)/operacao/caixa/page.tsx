import { Banknote, CircleDot, ClipboardList, DoorClosed, ScanBarcode, Search, ShoppingBag, Wallet } from "lucide-react";
import { AdminBadge, AdminMeasure, AdminSectionTitle } from "@/components/admin/admin-visual";
import { AdminPage, AdminRecord } from "@/components/admin/admin-page";
import { adminPanel } from "@/components/admin/admin-controls";
import { FormInput } from "@/components/admin/form-input";
import { CloseStoreCash, OpenStoreCash, ReturnStoreSale } from "@/components/admin/store-cash-forms";
import { Button } from "@/components/ui/button";
import { requireCapability } from "@/lib/admin-auth";
import { installmentLabel, money } from "@/lib/catalog";
import { prisma } from "@/lib/prisma";
import { saleNumber, storeDateTime, storePaymentLabels } from "@/lib/store-labels";
import { cashSessionTotals } from "@/lib/store-operations";

export default async function CashPage({ searchParams }: { searchParams: Promise<{ venda?: string; saved?: string }> }) {
  await requireCapability("manageCash");
  const query = await searchParams;
  const code = typeof query.venda === "string" ? query.venda.trim() : "";
  const number = Number(code.replace(/^B-/i, ""));
  const valid = /^\d{1,10}$/.test(code.replace(/^B-/i, "")) && number > 0 && number <= 2_147_483_647;
  const [current, sales, closed] = await Promise.all([
    prisma.storeCashSession.findFirst({ where: { closedAt: null } }),
    prisma.storeSale.findMany({
      where: code ? { number: valid ? number : -1 } : {}, orderBy: { createdAt: "desc" },
      take: 20, include: { lines: { orderBy: { name: "asc" } } },
    }),
    prisma.storeCashSession.findMany({ where: { closedAt: { not: null } }, orderBy: { closedAt: "desc" }, take: 12 }),
  ]);
  const totals = current ? await cashSessionTotals(current.id, current.openingCash) : null;
  const gross = totals?.payments.reduce((sum, payment) => sum + payment.sales, 0) ?? 0;
  const refunded = totals?.payments.reduce((sum, payment) => sum + payment.returns, 0) ?? 0;

  return (
    <AdminPage title="Caixa" appearance={{ tone: "emerald", icon: Wallet }} description="Abra o caixa, confira os pagamentos do balcão e feche com o dinheiro contado."
      saved={query.saved === "1"} actions={<Button href="/admin/operacao/balcao"><ScanBarcode className="size-4" aria-hidden /> Ir para o balcão</Button>}>
      <section className={adminPanel} aria-labelledby="cash-status">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <AdminSectionTitle id="cash-status" icon={Wallet} tone="emerald">Caixa atual</AdminSectionTitle>
            {current && <p className="mt-1 text-sm text-stone-600">Aberto por {current.openedBy} em {storeDateTime.format(current.openedAt)}</p>}
          </div>
          <AdminBadge tone={current ? "emerald" : "stone"} icon={current ? CircleDot : DoorClosed}>{current ? "Aberto" : "Fechado"}</AdminBadge>
        </div>
        {current && totals ? <>
          <dl className="grid gap-2 sm:grid-cols-3">
            <AdminMeasure label="Dinheiro inicial" value={money(current.openingCash)} tone="sky" icon={Banknote} />
            <AdminMeasure label={"Vendas do balcão · " + totals.salesCount} value={money(gross)} tone="emerald" icon={ShoppingBag} />
            <AdminMeasure label="Dinheiro esperado na gaveta" value={money(totals.expectedCash)} emphasis icon={Wallet} />
          </dl>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[23rem] text-left text-sm">
              <thead className="bg-emerald-50 text-emerald-950"><tr className="border-b border-emerald-200"><th className="py-2 pl-2" scope="col">Pagamento</th><th scope="col" className="py-2 text-right">Vendas</th><th scope="col" className="py-2 text-right">Devoluções</th><th scope="col" className="py-2 text-right">Líquido</th></tr></thead>
              <tbody>{totals.payments.map(row => <tr key={row.payment} className="border-b border-line">
                <th scope="row" className="py-2 pl-2 font-semibold">{storePaymentLabels[row.payment]}</th>
                <td className="text-right tabular-nums">{money(row.sales)}</td>
                <td className={"text-right tabular-nums " + (row.returns ? "font-semibold text-rose-800" : "text-stone-600")}>{money(row.returns)}</td>
                <td className="text-right font-semibold tabular-nums">{money(row.sales - row.returns)}</td>
              </tr>)}</tbody>
            </table>
          </div>
          {totals.returnsCount > 0 && <p className="text-sm text-stone-600">{totals.returnsCount} devoluções registradas · {money(refunded)}</p>}
          <CloseStoreCash sessionId={current.id} expected={totals.expectedCash} />
        </> : <OpenStoreCash />}
      </section>
      <section className="grid gap-3" aria-labelledby="cash-sales">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <AdminSectionTitle id="cash-sales" icon={ClipboardList} tone="sky">Vendas do balcão</AdminSectionTitle>
          <form className="flex flex-wrap items-end gap-2" action="/admin/operacao/caixa">
            <FormInput label="Número da venda" name="venda" defaultValue={code} placeholder="B-000001" />
            <Button type="submit" variant="secondary"><Search className="size-4" aria-hidden /> Buscar</Button>
            {code && <Button href="/admin/operacao/caixa" variant="secondary">Limpar</Button>}
          </form>
        </div>
        {!sales.length && <p className={adminPanel + " text-sm text-stone-600"}>{code ? "Venda não encontrada." : "As vendas registradas aparecem aqui."}</p>}
        {sales.map(sale => <AdminRecord key={sale.id} title={saleNumber(sale.number) + " · " + money(sale.total)}
          tone={sale.returnedAt ? "rose" : "emerald"} meta={sale.returnedAt ? "Devolvida" : storePaymentLabels[sale.payment] + " · " + storeDateTime.format(sale.createdAt)}>
          <ul className="divide-y divide-line text-sm">{sale.lines.map(line => <li key={line.id} className="flex flex-wrap justify-between gap-1 py-2">
            <span>{line.quantity} × {line.name} <span className="text-stone-600">({line.code})</span></span>
            <strong className="tabular-nums">{money(line.quantity * line.unitPrice)}</strong>
          </li>)}</ul>
          <p className="text-sm text-stone-700">
            Registrada por {sale.soldBy} · {storeDateTime.format(sale.createdAt)}
            {sale.discount > 0 ? " · Desconto " + money(sale.discount) : ""}
            {sale.deliveryFee > 0 ? " · Frete " + money(sale.deliveryFee) : ""}
            {sale.installments ? " · " + installmentLabel(sale.total, sale.installments) : ""}
          </p>
          <Button href={"/admin/imprimir/venda/" + sale.id} variant="secondary" className="w-fit">Imprimir comprovante</Button>
          {sale.returnedAt ? <p className="text-sm text-stone-700">Devolvida por {sale.returnedBy} · {storeDateTime.format(sale.returnedAt)} · {sale.returnReason}</p>
            : current && <ReturnStoreSale sessionId={current.id} saleId={sale.id} number={saleNumber(sale.number)} cash={sale.payment === "CASH"} />}
        </AdminRecord>)}
      </section>
      <section className="grid gap-3" aria-labelledby="cash-history">
        <AdminSectionTitle id="cash-history" icon={Banknote} tone="emerald">Últimos fechamentos</AdminSectionTitle>
        {!closed.length && <p className={adminPanel + " text-sm text-stone-600"}>Nenhum caixa fechado ainda.</p>}
        {closed.map(session => <AdminRecord key={session.id} title={storeDateTime.format(session.closedAt!)}
          tone={session.countedCash === session.expectedCash ? "emerald" : "amber"} meta={session.countedCash === session.expectedCash ? "Conferido" : "Com diferença"}>
          <p className="text-sm">Fechado por {session.closedBy} · Abertura em {storeDateTime.format(session.openedAt)}</p>
          <dl className="grid gap-2 text-sm sm:grid-cols-3">
            <div><dt>Dinheiro esperado</dt><dd className="font-semibold">{money(session.expectedCash ?? 0)}</dd></div>
            <div><dt>Dinheiro contado</dt><dd className="font-semibold">{money(session.countedCash ?? 0)}</dd></div>
            <div><dt>Diferença</dt><dd className="font-semibold">{money((session.countedCash ?? 0) - (session.expectedCash ?? 0))}</dd></div>
          </dl>
        </AdminRecord>)}
      </section>
    </AdminPage>
  );
}
