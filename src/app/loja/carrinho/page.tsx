
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Checkout } from "@/components/catalog/checkout";
import { Container } from "@/components/ui/container";
import { catalogProducts, catalogSettings, publicProduct } from "@/lib/catalog-data";
import { getSiteSetting } from "@/lib/content";
import { buildWhatsappUrl } from "@/lib/utils";
import { prisma } from "@/lib/prisma";

export const metadata: Metadata = { title: "Carrinho | Carro & Casa", robots: { index: false, follow: false } };

export default async function CartPage() {
  const [rows, zones, settings, site] = await Promise.all([
    catalogProducts(),
    prisma.catalogDeliveryZone.findMany({ orderBy: [{ city: "asc" }, { district: "asc" }] }),
    catalogSettings(),
    getSiteSetting(),
  ]);
  const now = new Date();
  return (
    <div className="bg-brand/10">
      <Container className="grid gap-5 py-7 sm:gap-6 sm:py-10">
        <Link href="/loja" className="inline-flex min-h-11 w-fit items-center gap-2 rounded-full border border-line bg-background px-4 text-sm font-semibold text-brand-dark hover:border-brand-dark/35 hover:bg-white">
          <ArrowLeft className="size-4" aria-hidden /> Voltar à loja
        </Link>
        <h1 className="text-balance text-3xl font-black text-brand-dark sm:text-4xl">Seu carrinho</h1>
        <Checkout recoveryUrl={buildWhatsappUrl(site.whatsappNumber, "Olá, gostaria de recuperar meus dados de compras no catálogo. Posso informar o código de um pedido anterior.")} products={rows.map(row => publicProduct(row, now))} zones={zones} settings={settings} storeAddress={site.address ?? "Combine a retirada com a loja pelo WhatsApp."} />
      </Container>
    </div>
  );
}
