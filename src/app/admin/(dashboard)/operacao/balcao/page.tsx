import { randomUUID } from "node:crypto";
import { Check, Package, ShoppingBag, Wallet } from "lucide-react";
import { Alert } from "@/components/admin/alert";
import { adminPanel } from "@/components/admin/admin-controls";
import { AdminPage } from "@/components/admin/admin-page";
import { StoreCounter } from "@/components/admin/store-counter";
import { Button } from "@/components/ui/button";
import { requireCapability } from "@/lib/admin-auth";
import { money } from "@/lib/catalog";
import { catalogSettings } from "@/lib/catalog-data";
import { prisma } from "@/lib/prisma";
import { saleNumber, storePaymentLabels } from "@/lib/store-labels";

export default async function CounterPage({ searchParams }: { searchParams: Promise<{ venda?: string }> }) {
  await requireCapability("manageStore");
  const { venda } = await searchParams;
  const [session, settings, sale] = await Promise.all([
    prisma.storeCashSession.findFirst({ where: { closedAt: null }, select: { id: true } }),
    catalogSettings(),
    venda && /^[a-z0-9]{1,64}$/i.test(venda) ? prisma.storeSale.findUnique({ where: { id: venda } }) : null,
  ]);

  return (
    <AdminPage title="Balcão" description="Busque os produtos, confira a venda e registre o pagamento." actions={<>
      <Button href="/admin/operacao/caixa" variant="secondary"><Wallet className="size-4" aria-hidden /> Caixa</Button>
      <Button href="/admin/operacao/estoque" variant="secondary"><Package className="size-4" aria-hidden /> Estoque físico</Button>
      <Button href="/admin/pedidos" variant="secondary"><ShoppingBag className="size-4" aria-hidden /> Pedidos online</Button>
    </>}>
      {sale && <Alert tone="success">
        <span className="flex flex-wrap items-center gap-2">
          <Check className="size-4" aria-hidden /> <strong>Venda {saleNumber(sale.number)} registrada</strong>
          <span>{money(sale.total)} · {storePaymentLabels[sale.payment]}</span>
          {sale.cashReceived !== null && <span>· Troco {money(sale.cashReceived - sale.total)}</span>}
        </span>
      </Alert>}
      {session ? <StoreCounter key={sale?.id ?? "nova"} sessionId={session.id} requestId={randomUUID()}
        settings={{ minimumInstallment: settings.minimumInstallment, maxInstallments: settings.maxInstallments, installmentsEnabled: settings.installmentsEnabled }} />
        : <section className={adminPanel}>
          <h2 className="text-lg font-bold">Caixa fechado</h2>
          <p className="text-sm text-stone-700">Para começar a vender, informe o dinheiro disponível no caixa.</p>
          <Button href="/admin/operacao/caixa" className="w-fit">Abrir caixa</Button>
        </section>}
    </AdminPage>
  );
}
