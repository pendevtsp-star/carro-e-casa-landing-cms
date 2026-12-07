import Link from "next/link";
import { Calculator, Search } from "lucide-react";
import { AdminPage } from "@/components/admin/admin-page";
import { adminNameLink, adminPanel } from "@/components/admin/admin-controls";
import { FormInput } from "@/components/admin/form-input";
import { StoreMarkupForm } from "@/components/admin/store-markup-form";
import { Button } from "@/components/ui/button";
import { requireCapability } from "@/lib/admin-auth";
import { money } from "@/lib/catalog";
import { prisma } from "@/lib/prisma";

const path = "/admin/operacao/markup";

export default async function MarkupPage({ searchParams }: { searchParams: Promise<{ busca?: string; produto?: string }> }) {
  await requireCapability("manageStore");
  const { busca, produto } = await searchParams;
  const term = typeof busca === "string" ? busca.trim().slice(0, 120) : "";
  const match = { contains: term.replace(/[\\%_]/g, "\\$&"), mode: "insensitive" as const };
  const [products, product] = await Promise.all([
    prisma.catalogProduct.findMany({
      where: { archivedAt: null, ...(term ? { OR: [{ name: match }, { code: match }, { barcode: term }] } : {}) },
      select: { id: true, code: true, name: true, price: true, pricing: { select: { purchaseCost: true, purchaseFees: true } } },
      orderBy: [{ name: "asc" }, { id: "asc" }], take: 25,
    }),
    typeof produto === "string" && /^[a-z0-9]{1,64}$/i.test(produto) ? prisma.catalogProduct.findUnique({
      where: { id: produto, archivedAt: null }, select: { id: true, name: true, price: true, pricing: true },
    }) : null,
  ]);
  return <AdminPage title="Markup" description="Calcule o preço de venda com base no custo, nas despesas e na margem que você quer obter.">
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
      <section className={adminPanel}>
        <h2 className="flex items-center gap-2 text-lg font-bold"><Calculator className="size-5" aria-hidden /> Produtos</h2>
        <form action={path} className="flex flex-wrap items-end gap-2">
          <FormInput name="busca" label="Nome, código ou código de barras" defaultValue={term} className="min-w-40 flex-1" />
          <Button type="submit" variant="secondary"><Search className="size-4" aria-hidden /> Buscar</Button>
        </form>
        <ul className="divide-y divide-line">{products.map(row => <li key={row.id} className="grid gap-1 py-2">
          <Link href={path + "?" + new URLSearchParams({ busca: term, produto: row.id })} className={adminNameLink}
            aria-current={product?.id === row.id ? "true" : undefined}>{row.name}</Link>
          <p className="text-xs text-stone-600">{row.code} · Venda {money(row.price)}
            {row.pricing ? " · Custo " + money(row.pricing.purchaseCost + row.pricing.purchaseFees) : " · Custo a informar"}</p>
        </li>)}</ul>
        {!products.length && <p className="text-sm">Nenhum produto encontrado.</p>}
      </section>
      {product ? <StoreMarkupForm key={product.id} product={{ id: product.id, name: product.name, price: product.price }}
        initial={product.pricing ? {
          purchaseCost: product.pricing.purchaseCost, purchaseFees: product.pricing.purchaseFees, overhead: product.pricing.overhead,
          taxes: product.pricing.taxes, sellingFees: product.pricing.sellingFees, profitMargin: product.pricing.profitMargin,
        } : null} version={product.pricing?.updatedAt.toISOString() ?? ""} />
        : <p className={adminPanel + " text-sm text-stone-600"}>Escolha um produto para calcular o preço.</p>}
    </div>
  </AdminPage>;
}
