import type { Metadata } from "next";
import { Button } from "@/components/ui/button";
import { buildWhatsappUrl } from "@/lib/utils";

import { PublicShell } from "@/components/public/public-shell";
import { Container } from "@/components/ui/container";
import { getLegalPage, getSeoSetting, getSiteSetting } from "@/lib/content";
import { pageMetadata } from "@/lib/metadata";

export async function generateMetadata(): Promise<Metadata> {
  return pageMetadata(await getSeoSetting("termos-de-uso"));
}

export default async function TermosPage() {
  const [page, site] = await Promise.all([getLegalPage("termos-de-uso"), getSiteSetting()]);

  return (
    <PublicShell>
      <main className="bg-background py-20">
        <Container className="max-w-4xl">
          <p className="text-xs font-bold uppercase tracking-[0.22em] text-brand-dark/45">Legal</p>
          <h1 className="mt-3 text-4xl font-semibold text-brand-dark">{page.title}</h1>
          <article className="mt-8 whitespace-pre-line rounded-lg border border-brand-dark/10 bg-white p-6 text-base leading-8 text-brand-dark/70">
            {page.content}
          </article>
          <Button className="mt-5" target="_blank" href={buildWhatsappUrl(site.whatsappNumber, "Olá, preciso de ajuda com um pedido do catálogo.")}>Falar com a loja sobre um pedido</Button>
        </Container>
      </main>
    </PublicShell>
  );
}
