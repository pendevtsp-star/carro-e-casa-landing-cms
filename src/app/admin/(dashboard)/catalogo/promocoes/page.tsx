
import Link from "next/link";
import { ArrowUpRight, Pencil, Plus, Search } from "lucide-react";
import { saveMonthlyHighlightsAction, savePromotionAction } from "@/app/admin/catalog-actions";
import { AdminPage } from "@/components/admin/admin-page";
import { adminNameLink, adminPanel } from "@/components/admin/admin-controls";
import { CatalogPromotionConfirmation } from "@/components/admin/catalog-promotion-confirmation";
import { CatalogPromotionDialog } from "@/components/admin/catalog-promotion-dialog";
import { Alert } from "@/components/admin/alert";
import { FormCheckbox, FormInput, FormSelect } from "@/components/admin/form-input";
import { PromotionBadge } from "@/components/admin/promotion-badge";
import { PromotionFields } from "@/components/admin/promotion-fields";
import { Button } from "@/components/ui/button";
import { requireCapability } from "@/lib/admin-auth";
import { money, normalizeRegion } from "@/lib/catalog";
import { catalogSettings, monthlyCatalogSales } from "@/lib/catalog-data";
import { promotionDateLabel, promotionLabels, promotionStatus } from "@/lib/catalog-promotions";
import { prisma } from "@/lib/prisma";

const pagePath = "/admin/catalogo/promocoes";
const filters = [{ value: "", label: "Todas as situações" }, ...Object.entries(promotionLabels).map(([value, label]) => ({ value, label }))];

export default async function PromotionsPage({ searchParams }: {
  searchParams: Promise<{ saved?: string; erro?: string; editar?: string; busca?: string; status?: string }>;
}) {
  await requireCapability("manageCatalog");
  const [params, settings, products] = await Promise.all([
    searchParams,
    catalogSettings(),
    prisma.catalogProduct.findMany({
      where: { archivedAt: null },
      select: { id: true, name: true, code: true, price: true, active: true, isKit: true, featured: true, promotionPrice: true,
        promotionStart: true, promotionEnd: true, stackDiscount: true },
      orderBy: [{ name: "asc" }, { code: "asc" }],
    }),
  ]);
  const now = new Date();
  const search = typeof params.busca === "string" ? params.busca.trim().slice(0, 100) : "";
  const status = filters.some(filter => filter.value === params.status) ? params.status : "";
  const edit = products.find(product => product.id === params.editar);
  const rows = products.map(product => ({ ...product, status: promotionStatus(product, now) }))
    .filter(product => (!status || product.status === status) && normalizeRegion(product.name + " " + product.code).includes(normalizeRegion(search)))
    .sort((a, b) => filters.findIndex(filter => filter.value === a.status) - filters.findIndex(filter => filter.value === b.status));
  const sales = await monthlyCatalogSales(products.filter(product => product.active).map(product => product.id), now);
  const names = new Map(products.map(product => [product.id, product.name]));

  return (
    <AdminPage title="Promoções" description="Acompanhe as ofertas dos produtos e kits e ajuste a vitrine do catálogo." saved={params.saved === "1"} actions={<>
      {products.length > 0 && <Button href={pagePath + "#editar-promocao"}><Plus className="size-4" aria-hidden /> Nova promoção</Button>}
      {settings.enabled && <Button variant="secondary" href="/loja?promocao=1">Ver ofertas na loja <ArrowUpRight className="size-4" aria-hidden /></Button>}
    </>}>
      {params.erro && <Alert tone="warning">{params.erro}</Alert>}
      {products.length > 0 && (
        <section id="editar-promocao" className={adminPanel + " scroll-mt-24"}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-bold">{edit ? (edit.promotionPrice === null ? "Criar promoção" : "Editar promoção") : "Adicionar promoção"}</h2>
          </div>
          <form key={edit ? edit.id + ":" + edit.promotionPrice : "new"} action={savePromotionAction} className="grid items-start gap-4">
            {edit ? <>
              <input type="hidden" name="id" value={edit.id} />
              <p className="font-semibold">{edit.name} · {money(edit.price)}</p>
            </> : (
              <FormSelect label="Produto ou kit" name="id" required options={[
                { value: "", label: "Selecione um item" },
                ...products.map(product => ({ value: product.id, label: product.name + " · " + product.code + " · " + money(product.price) + (product.active ? "" : " · Oculto") })),
              ]} />
            )}
            <div className="grid items-start gap-4 md:grid-cols-3"><PromotionFields product={edit} required /></div>
            <FormCheckbox label="Acumula com desconto por pagamento" name="stackDiscount" defaultChecked={edit?.stackDiscount}
              help="Vale quando as regras gerais e da categoria seguem a opção do produto." />
            <div><Button type="submit">Salvar promoção</Button></div>
          </form>
          {edit && edit.promotionPrice !== null && (
            <CatalogPromotionConfirmation id={edit.id} name={edit.name} operation="delete"
              snapshot={{
                price: edit.price, promotionPrice: edit.promotionPrice, promotionStart: edit.promotionStart,
                promotionEnd: edit.promotionEnd, stackDiscount: edit.stackDiscount,
              }} />
          )}
        </section>
      )}
      <section className={adminPanel}>
        <h2 className="text-xl font-bold">Situação das promoções</h2>
        <form action={pagePath} className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
          <FormInput label="Nome ou código" name="busca" defaultValue={search} />
          <FormSelect label="Situação" name="status" defaultValue={status ?? ""} options={filters} />
          <Button variant="secondary" type="submit"><Search className="size-4" aria-hidden /> Filtrar</Button>
        </form>
        {rows.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-background text-stone-700">
                <tr><th scope="col" className="py-2 pr-4">Produto ou kit</th><th scope="col" className="px-2">Situação</th>
                  <th scope="col" className="px-2">Preços</th><th scope="col" className="px-2">Período</th><th scope="col" className="px-2">Ações</th></tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {rows.map(item => (
                  <tr key={item.id} className="hover:bg-brand/5">
                    <td className="py-3 pr-4">
                      <Link href={"/admin/catalogo/" + item.id} className={adminNameLink}>{item.name}<Pencil className="size-3.5 shrink-0 text-stone-500" aria-hidden /></Link>
                      <p className="text-xs text-neutral-600">{item.code}{item.active ? "" : " · Oculto no catálogo"}</p>
                    </td>
                    <td className="px-2"><PromotionBadge status={item.status} /></td>
                    <td className="whitespace-nowrap px-2">
                      <p>{money(item.price)}</p>
                      {item.promotionPrice !== null && <p className="font-semibold text-green-800">{money(item.promotionPrice)} na oferta</p>}
                    </td>
                    <td className="whitespace-nowrap px-2 text-xs text-neutral-700">
                      {item.promotionPrice !== null && <>
                        <p>{item.promotionStart ? promotionDateLabel(item.promotionStart) : "Início imediato"}</p>
                        <p>{item.promotionEnd ? "Até " + promotionDateLabel(item.promotionEnd) : "Sem data de fim"}</p>
                      </>}
                    </td>
                    <td className="whitespace-nowrap px-2">
                      <div className="grid gap-1">
                        <div className="-ml-2">
                          <CatalogPromotionDialog id={item.id} name={item.name} price={item.price}
                            promotionPrice={item.promotionPrice} promotionStart={item.promotionStart}
                            promotionEnd={item.promotionEnd} stackDiscount={item.stackDiscount} />
                        </div>
                        {(item.status === "active" || item.status === "scheduled") && (
                          <div className="-ml-2">
                            <CatalogPromotionConfirmation id={item.id} name={item.name}
                              operation={item.status === "active" ? "end" : "cancel"}
                              snapshot={{
                                price: item.price, promotionPrice: item.promotionPrice, promotionStart: item.promotionStart,
                                promotionEnd: item.promotionEnd, stackDiscount: item.stackDiscount,
                              }} />
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <Alert>Nenhum item encontrado para esse filtro.</Alert>}
      </section>
      <section className="grid gap-4 rounded-xl border border-neutral-200 bg-white p-4 sm:p-6">
        <h2 className="text-xl font-bold">Destaques e mais vendidos do mês</h2>
        <form action={saveMonthlyHighlightsAction} className="grid gap-3">
          <FormCheckbox label="Completar Destaques com os mais vendidos do mês" name="monthlyHighlights"
            defaultChecked={settings.monthlyHighlights} help="Os destaques marcados no cadastro têm prioridade. Os mais vendidos disponíveis ocupam as vagas restantes." />
          <div><Button variant="secondary" type="submit">Salvar destaques</Button></div>
        </form>
        {sales.length > 0 ? (
          <ul className="grid gap-2">
            {sales.map(sale => <li key={sale.productId} className="flex justify-between gap-4 border-t border-neutral-100 py-2 text-sm">
              <span>{names.get(sale.productId)}</span><span className="whitespace-nowrap font-bold">{sale._sum.quantity} un.</span>
            </li>)}
          </ul>
        ) : <p className="text-sm text-neutral-700">Assim que houver pedidos confirmados no mês, o ranking aparece aqui.</p>}
      </section>
    </AdminPage>
  );
}
