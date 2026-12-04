import Link from "next/link";
import { Pencil, Plus, TicketPercent } from "lucide-react";
import { saveCatalogCoupon } from "@/app/admin/catalog-actions";
import { AdminPage } from "@/components/admin/admin-page";
import { adminAction, adminPanel } from "@/components/admin/admin-controls";
import { Alert } from "@/components/admin/alert";
import { FormCheckbox, FormInput, FormSelect } from "@/components/admin/form-input";
import { Button } from "@/components/ui/button";
import { CurrencyInput } from "@/components/catalog/currency-input";
import { requireCapability } from "@/lib/admin-auth";
import { money } from "@/lib/catalog";
import { couponValidity, isCouponCode, normalizeCouponCode } from "@/lib/catalog-coupons";
import { promotionDateInput, promotionDateLabel } from "@/lib/catalog-promotions";
import { prisma } from "@/lib/prisma";

const path = "/admin/catalogo/cupons";
const kinds = [
  { value: "PERCENT", label: "Percentual (%)" },
  { value: "FIXED", label: "Valor fixo (R$)" },
];
const percent = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 2 });
const statuses = {
  valid: { label: "Ativo", style: "bg-emerald-100 text-emerald-950" },
  scheduled: { label: "Agendado", style: "bg-sky-100 text-sky-950" },
  expired: { label: "Vencido", style: "bg-amber-100 text-amber-950" },
  inactive: { label: "Inativo", style: "bg-stone-100 text-stone-800" },
};

export default async function CouponsPage({ searchParams }: {
  searchParams: Promise<{ editar?: string; saved?: string; erro?: string }>;
}) {
  await requireCapability("manageCatalog");
  const [query, coupons] = await Promise.all([
    searchParams,
    prisma.catalogCoupon.findMany({ orderBy: [{ active: "desc" }, { code: "asc" }] }),
  ]);
  const now = new Date();
  const code = typeof query.editar === "string" ? normalizeCouponCode(query.editar) : "";
  const editing = isCouponCode(code) ? coupons.find(coupon => coupon.code === code) : undefined;

  return (
    <AdminPage title="Cupons" description="Gerencie os códigos de desconto, a validade e as condições de uso." saved={query.saved === "1"} actions={
      <Button href={path + "#editar-cupom"}><Plus className="size-4" aria-hidden /> Novo cupom</Button>
    }>
      {query.erro && <Alert tone="warning">{query.erro}</Alert>}
      {query.editar && !editing && !query.erro && <Alert tone="warning">Cupom não encontrado.</Alert>}
      <section id="editar-cupom" className={adminPanel + " scroll-mt-24"}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-lg font-bold"><TicketPercent className="size-5 shrink-0 text-amber-800" aria-hidden />
            {editing ? "Editar cupom " + editing.code : "Novo cupom"}
          </h2>
        </div>
        <form action={saveCatalogCoupon} className="grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {editing ? <input type="hidden" name="currentCode" value={editing.code} />
            : <FormInput label="Código do cupom" name="code" placeholder="Ex. BEMVINDO10" required />}
          <FormSelect label="Tipo de desconto" name="kind" options={kinds} defaultValue={editing?.kind ?? "PERCENT"} required />
          <FormInput label="Valor do desconto" name="amount" placeholder="Ex. 10,00"
            defaultValue={editing ? (editing.amount / 100).toFixed(2).replace(".", ",") : undefined}
            help="Digite o número no formato brasileiro. O tipo define se o valor será em % ou em reais." required />
          <CurrencyInput label="Compra mínima (opcional)" name="minimumAmount" cents={editing?.minimumAmount || null} />
          <FormInput label="Válido a partir de (opcional)" name="validFrom" type="datetime-local"
            defaultValue={promotionDateInput(editing?.validFrom)} />
          <FormInput label="Válido até (opcional)" name="validUntil" type="datetime-local"
            defaultValue={promotionDateInput(editing?.validUntil)} />
          <FormCheckbox label="Somente um uso por cliente" name="oncePerCustomer" defaultChecked={editing?.oncePerCustomer}
            help="O limite usa o telefone informado no pedido." />
          <FormCheckbox label="Cupom ativo" name="active" defaultChecked={editing?.active ?? true} />
          <div className="sm:col-span-2 lg:col-span-3"><Button type="submit">Salvar cupom</Button></div>
        </form>
        <p className="text-sm text-neutral-700">A compra mínima e o desconto do cupom usam o valor dos produtos após promoções e descontos por pagamento, antes do frete. A validade segue o horário da loja.</p>
      </section>
      <section aria-labelledby="cupons-cadastrados" className={adminPanel}>
        <h2 id="cupons-cadastrados" className="text-lg font-bold">Cupons cadastrados</h2>
        {!coupons.length ? <p className="text-sm text-neutral-700">Nenhum cupom cadastrado.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-96 text-left text-sm">
              <thead className="border-b border-line bg-background text-stone-700"><tr>
                <th scope="col" className="p-2">Código</th>
                <th scope="col" className="p-2">Desconto</th>
                <th scope="col" className="p-2">Regras</th>
                <th scope="col" className="p-2">Situação</th>
                <th scope="col" className="p-2">Ações</th>
              </tr></thead>
              <tbody className="divide-y divide-neutral-100">
                {coupons.map(coupon => {
                  const status = statuses[coupon.active ? couponValidity(coupon, now) : "inactive"];
                  return <tr key={coupon.code} className="hover:bg-brand/5">
                    <td className="p-2"><code className="rounded-md bg-brand/15 px-2 py-1 text-xs font-bold">{coupon.code}</code></td>
                    <td className="whitespace-nowrap p-2 font-semibold tabular-nums">{coupon.kind === "FIXED" ? money(coupon.amount) : percent.format(coupon.amount / 10_000)}</td>
                    <td className="p-2 text-neutral-700">
                      {coupon.validFrom && <p>De {promotionDateLabel(coupon.validFrom)}</p>}
                      {coupon.validUntil && <p>Até {promotionDateLabel(coupon.validUntil)}</p>}
                      {coupon.minimumAmount > 0 && <p>Mínimo {money(coupon.minimumAmount)}</p>}
                      {coupon.oncePerCustomer && <p>Um uso por cliente</p>}
                      {!coupon.validFrom && !coupon.validUntil && !coupon.minimumAmount && !coupon.oncePerCustomer && "—"}
                    </td>
                    <td className="p-2"><span className={"whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold " + status.style}>{status.label}</span></td>
                    <td className="p-2"><Link href={path + "?editar=" + encodeURIComponent(coupon.code) + "#editar-cupom"}
                      aria-label={"Editar cupom " + coupon.code} className={adminAction}><Pencil className="size-4" aria-hidden /> Editar</Link></td>
                  </tr>;
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </AdminPage>
  );
}
