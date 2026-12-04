import Link from "next/link";
import { saveCatalogCoupon } from "@/app/admin/catalog-actions";
import { AdminPage } from "@/components/admin/admin-page";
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
const statusLabels = { valid: "Ativo", scheduled: "Agendado", expired: "Vencido" };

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
    <AdminPage title="Cupons" description="Cadastre códigos de desconto para usar no checkout." saved={query.saved === "1"}>
      <Link href="/admin/catalogo" className="w-fit text-sm font-bold underline">Voltar ao catálogo</Link>
      {query.erro && <Alert tone="warning">{query.erro}</Alert>}
      {query.editar && !editing && !query.erro && <Alert tone="warning">Cupom não encontrado.</Alert>}
      <section id="editar-cupom" className="grid gap-4 rounded-xl border border-neutral-200 bg-white p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold">{editing ? "Editar cupom " + editing.code : "Novo cupom"}</h2>
          {editing && <Link href={path + "#editar-cupom"} className="text-sm font-semibold underline">Novo cupom</Link>}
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
      <section aria-labelledby="cupons-cadastrados" className="grid gap-3 rounded-xl border border-neutral-200 bg-white p-4 sm:p-6">
        <h2 id="cupons-cadastrados" className="text-lg font-bold">Cupons cadastrados</h2>
        {!coupons.length ? <p className="text-sm text-neutral-700">Nenhum cupom cadastrado.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-80 text-left text-sm">
              <thead className="border-b border-neutral-200"><tr>
                <th scope="col" className="p-2">Código</th>
                <th scope="col" className="p-2">Desconto</th>
                <th scope="col" className="p-2">Regras</th>
                <th scope="col" className="p-2">Situação</th>
                <th scope="col" className="p-2">Ações</th>
              </tr></thead>
              <tbody className="divide-y divide-neutral-100">
                {coupons.map(coupon => (
                  <tr key={coupon.code}>
                    <td className="p-2 font-bold">{coupon.code}</td>
                    <td className="whitespace-nowrap p-2">{coupon.kind === "FIXED" ? money(coupon.amount) : percent.format(coupon.amount / 10_000)}</td>
                    <td className="p-2 text-neutral-700">
                      {coupon.validFrom && <p>De {promotionDateLabel(coupon.validFrom)}</p>}
                      {coupon.validUntil && <p>Até {promotionDateLabel(coupon.validUntil)}</p>}
                      {coupon.minimumAmount > 0 && <p>Mínimo {money(coupon.minimumAmount)}</p>}
                      {coupon.oncePerCustomer && <p>Um uso por cliente</p>}
                      {!coupon.validFrom && !coupon.validUntil && !coupon.minimumAmount && !coupon.oncePerCustomer && "—"}
                    </td>
                    <td className="p-2">{coupon.active ? statusLabels[couponValidity(coupon, now)] : "Inativo"}</td>
                    <td className="p-2"><Link href={path + "?editar=" + encodeURIComponent(coupon.code) + "#editar-cupom"}
                      aria-label={"Editar cupom " + coupon.code} className="font-semibold underline">Editar</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </AdminPage>
  );
}
