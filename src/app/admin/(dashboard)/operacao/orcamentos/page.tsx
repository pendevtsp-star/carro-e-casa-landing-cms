import { ArrowUpRight, FileText, Plus, Search } from "lucide-react";
import { AdminPage } from "@/components/admin/admin-page";
import { adminNameLink, adminPanel } from "@/components/admin/admin-controls";
import { AdminSectionTitle } from "@/components/admin/admin-visual";
import { StoreQuoteStatus } from "@/components/admin/store-quote-status";
import { FormInput } from "@/components/admin/form-input";
import { Button } from "@/components/ui/button";
import { requireCapability } from "@/lib/admin-auth";
import { money, phoneDigits } from "@/lib/catalog";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { storeDateTime } from "@/lib/store-labels";
import { quoteNumber, quoteStatus } from "@/lib/store-quotes";
import Link from "next/link";

const path = "/admin/operacao/orcamentos";
const take = 25;

export default async function QuoteListPage({ searchParams }: {
  searchParams: Promise<{ busca?: string; pagina?: string }>;
}) {
  await requireCapability("operateCounter");
  const query = await searchParams;
  const term = typeof query.busca === "string" ? query.busca.trim().slice(0, 120) : "";
  const rawNumber = term.replace(/^O-/i, "");
  const number = /^\d{1,10}$/.test(rawNumber) && Number(rawNumber) <= 2_147_483_647 ? Number(rawNumber) : null;
  const phone = phoneDigits(term);
  const where: Prisma.StoreQuoteWhereInput = term ? {
    OR: [
      { customer: { contains: term.replace(/[\\%_]/g, "\\$&"), mode: "insensitive" } },
      ...(number === null ? [] : [{ number }]),
      ...(phone.length >= 4 ? [{ phone: { contains: phone } }] : []),
    ],
  } : {};
  const count = await prisma.storeQuote.count({ where });
  const pages = Math.max(1, Math.ceil(count / take));
  const page = /^\d{1,6}$/.test(query.pagina ?? "") ? Math.max(1, Math.min(Number(query.pagina), pages)) : 1;
  const entries = await prisma.storeQuote.findMany({
    where, orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: (page - 1) * take, take, include: { sale: { select: { id: true } } },
  });
  const link = (next: number) => path + "?" + new URLSearchParams({ busca: term, pagina: String(next) });
  return <AdminPage title="Orçamentos" appearance={{ tone: "indigo", icon: FileText }} description="Monte uma proposta, informe a validade e abra no balcão quando o cliente aprovar."
    actions={<Button href={path + "/novo"}><Plus className="size-4" aria-hidden /> Novo orçamento</Button>}>
    <section className={adminPanel} aria-labelledby="quote-list">
      <AdminSectionTitle id="quote-list" tone="indigo" icon={FileText}>Lista de orçamentos</AdminSectionTitle>
      <form action={path} className="flex flex-wrap items-end gap-2 rounded-xl border border-indigo-100 bg-indigo-50/60 p-3">
        <FormInput label="Cliente, telefone ou número" name="busca" defaultValue={term} maxLength={120} placeholder="Ex. O-000001" className="min-w-0 flex-1 basis-52" />
        <Button type="submit" variant="secondary"><Search className="size-4" aria-hidden /> Buscar</Button>
        {term && <Button href={path} variant="secondary">Limpar</Button>}
      </form>
      {!entries.length && <p className="rounded-xl border border-dashed border-line px-4 py-6 text-sm text-stone-600">Nenhum orçamento encontrado.</p>}
      {!!entries.length && <ul className="grid gap-2">{entries.map(quote => {
        const status = quoteStatus(quote);
        return <li key={quote.id} className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 rounded-xl border border-stone-200 bg-white p-3 hover:border-indigo-300 hover:bg-indigo-50/40 sm:grid-cols-[minmax(0,1fr)_9rem_8rem] sm:p-4">
          <div className="col-span-2 min-w-0 sm:col-span-1">
            <Link href={path + "/" + quote.id} className={adminNameLink + " gap-2 text-indigo-950"}>
              <span className="min-w-0 break-words">{quoteNumber(quote.number)} · {quote.customer || "Cliente não informado"}</span>
              <ArrowUpRight className="size-4 shrink-0" aria-hidden />
            </Link>
            <p className="mt-1 text-xs text-stone-600">{storeDateTime.format(quote.createdAt)} · {quote.createdBy}</p>
          </div>
          <StoreQuoteStatus status={status} />
          <strong className="text-right text-base text-brand-dark tabular-nums">{money(quote.total)}</strong>
        </li>;
      })}</ul>}
      {pages > 1 && <nav aria-label="Páginas de orçamentos" className="flex flex-wrap items-center gap-2">
        {page > 1 && <Button href={link(page - 1)} variant="secondary">Anterior</Button>}
        <span className="text-sm">Página {page} de {pages}</span>
        {page < pages && <Button href={link(page + 1)} variant="secondary">Próxima</Button>}
      </nav>}
    </section>
  </AdminPage>;
}
