import Link from "next/link";
import { Calculator, Search } from "lucide-react";
import { AdminPage } from "@/components/admin/admin-page";
import { adminNameLink, adminPanel } from "@/components/admin/admin-controls";
import { AdminBadge, AdminSectionTitle } from "@/components/admin/admin-visual";
import { cn } from "@/lib/utils";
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
  return <AdminPage title="Markup" appearance={{ tone: "violet", icon: Calculator }} description="Calcule o preço de venda com base no custo, nas despesas e na margem que você quer obter.">
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
      <section className={adminPanel}>
        <AdminSectionTitle icon={Calculator} tone="violet">Produtos</AdminSectionTitle>
        <form action={path} className="flex flex-wrap items-end gap-2">
          <FormInput name="busca" label="Nome, código ou código de barras" defaultValue={term} className="min-w-0 flex-1 basis-40" />
          <Button type="submit" variant="secondary"><Search className="size-4" aria-hidden /> Buscar</Button>
        </form>
        <ul className="grid gap-1.5">{products.map(row => <li key={row.id} className={cn("grid gap-1 rounded-lg border p-2.5", product?.id === row.id ? "border-violet-300 bg-violet-100" : "border-stone-200 bg-white hover:bg-violet-50")}>
          <Link href={path + "?" + new URLSearchParams({ busca: term, produto: row.id })} className={adminNameLink}
            aria-current={product?.id === row.id ? "true" : undefined}>{row.name}</Link>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-stone-700">
            <span>{row.code} · Venda {money(row.price)}</span>
            <AdminBadge tone={row.pricing ? "violet" : "amber"}>{row.pricing ? "Custo " + money(row.pricing.purchaseCost + row.pricing.purchaseFees) : "Custo a informar"}</AdminBadge>
          </div>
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
