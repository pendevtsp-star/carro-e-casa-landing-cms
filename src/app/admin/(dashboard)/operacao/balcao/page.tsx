import { randomUUID } from "node:crypto";
import { Check, ClipboardList, FileText, Package, Printer, ScanBarcode, ShoppingBag, Users, Wallet } from "lucide-react";
import { Notification } from "@/components/admin/toast";
import { Alert } from "@/components/admin/alert";
import { adminPanel } from "@/components/admin/admin-controls";
import { AdminSectionTitle } from "@/components/admin/admin-visual";
import { AdminPage } from "@/components/admin/admin-page";
import { StoreInstall } from "@/components/admin/store-install";
import { StoreCounter } from "@/components/admin/store-counter";
import { Button } from "@/components/ui/button";
import { requireCapability } from "@/lib/admin-auth";
import { can } from "@/lib/admin-permissions";
import { money } from "@/lib/catalog";
import { catalogSettings } from "@/lib/catalog-data";
import { prisma } from "@/lib/prisma";
import { saleNumber, storePaymentLabels } from "@/lib/store-labels";
import { orderPath, quoteNumber, quoteStatus } from "@/lib/store-quotes";
import { quoteDraft } from "@/lib/store-quote-view";

export default async function CounterPage({ searchParams }: { searchParams: Promise<{ venda?: string; orcamento?: string }> }) {
  const user = await requireCapability("operateCounter");
  const { venda, orcamento } = await searchParams;
  const canCash = can(user, "manageCash");
  const [session, settings, sale, quote] = await Promise.all([
    prisma.storeCashSession.findFirst({ where: { closedAt: null }, select: { id: true } }),
    catalogSettings(),
    venda && /^[a-z0-9]{1,64}$/i.test(venda) ? prisma.storeSale.findUnique({ where: { id: venda } }) : null,
    typeof orcamento === "string" && /^[a-z0-9]{1,64}$/i.test(orcamento)
      ? prisma.storeQuote.findUnique({ where: { id: orcamento }, include: { lines: true, sale: { select: { id: true } } } }) : null,
  ]);
  const usableQuote = quote && ["Em aberto", "Reservado"].includes(quoteStatus(quote)) ? quote : null;
  const reference = usableQuote && quoteNumber(usableQuote.number, usableQuote.reservedAt);

  return (
    <AdminPage title="Balcão" appearance={{ tone: "amber", icon: ScanBarcode }} description="Busque os produtos, confira a venda e registre o pagamento." actions={<>
      {canCash && <Button href="/admin/operacao/caixa" variant="secondary"><Wallet className="size-4" aria-hidden /> Caixa</Button>}
      {can(user, "manageStock") && <Button href="/admin/operacao/estoque" variant="secondary"><Package className="size-4" aria-hidden /> Estoque físico</Button>}
      {can(user, "manageOrders") && <Button href="/admin/pedidos" variant="secondary"><ShoppingBag className="size-4" aria-hidden /> Pedidos online</Button>}
      <Button href="/admin/operacao/orcamentos" variant="secondary"><FileText className="size-4" aria-hidden /> Orçamentos</Button>
      <Button href={orderPath} variant="secondary"><ClipboardList className="size-4" aria-hidden /> Pedidos de venda</Button>
      <Button href="/admin/operacao/clientes" variant="secondary"><Users className="size-4" aria-hidden /> Clientes</Button>
      <StoreInstall />
    </>}>
      <Notification message={sale ? "Venda " + saleNumber(sale.number) + " registrada." : null} tone="success" trigger={sale?.id} />
      {sale && <section className={adminPanel + " !border-emerald-300 !bg-emerald-50"} aria-label="Comprovante da última venda">
        <span className="flex flex-wrap items-center gap-2">
          <Check className="size-4 text-emerald-800" aria-hidden /> <strong>Venda {saleNumber(sale.number)}</strong>
          <span>{money(sale.total)} · {storePaymentLabels[sale.payment]}{sale.installments && " · " + sale.installments + " parcelas"}</span>
          {sale.customerName && <span>· {sale.customerName}</span>}
          {sale.cashReceived !== null && <span>· Troco {money(sale.cashReceived - sale.total)}</span>}
          <Button href={"/admin/imprimir/venda/" + sale.id} variant="secondary" className="h-9"><Printer className="size-4" aria-hidden /> Imprimir comprovante</Button>
        </span>
      </section>}
      {orcamento && (usableQuote ? <Alert>{usableQuote.reservedAt ? "Pedido " : "Venda do orçamento "}{reference}. Confira o pagamento para concluir.</Alert>
        : <Notification message="Este pedido ou orçamento está indisponível para venda." tone="warning" />)}
      {session && (!orcamento || usableQuote) ? <StoreCounter key={usableQuote?.updatedAt.toISOString() ?? sale?.id ?? "nova"} sessionId={session.id} requestId={randomUUID()}
        quote={usableQuote ? quoteDraft(usableQuote) : undefined}
        customerLabel={usableQuote?.reservedAt ? usableQuote.customer ?? undefined : undefined}
        settings={{ minimumInstallment: settings.minimumInstallment, maxInstallments: settings.maxInstallments, installmentsEnabled: settings.installmentsEnabled }} />
        : !session && <section className={adminPanel}>
          <AdminSectionTitle tone="amber" icon={Wallet}>Caixa fechado</AdminSectionTitle>
          <p className="text-sm text-stone-700">Para começar a vender, informe o dinheiro disponível no caixa.</p>
          {canCash ? <Button href="/admin/operacao/caixa" className="w-fit">Abrir caixa</Button>
            : <p className="text-sm text-stone-700">Peça ao operador de caixa para abrir o turno.</p>}
        </section>}
    </AdminPage>
  );
}
