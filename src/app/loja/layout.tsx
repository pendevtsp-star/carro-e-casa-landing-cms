
import Link from "next/link";
import { notFound } from "next/navigation";
import { PublicShell } from "@/components/public/public-shell";
import { CatalogCartProvider, CartLink } from "@/components/catalog/cart-provider";
import { Container } from "@/components/ui/container";
import { catalogEnabled, catalogProducts, publicProduct } from "@/lib/catalog-data";

export const dynamic = "force-dynamic";

export default async function CatalogLayout({ children }: { children: React.ReactNode }) {
  if (!await catalogEnabled()) notFound();
  const now = new Date();
  const products = (await catalogProducts()).map(row => {
    const { id, name, price, promotionPrice, stock, imageUrl } = publicProduct(row, now);
    return { id, name, price, promotionPrice, stock, imageUrl };
  });
  return (
    <PublicShell>
      <CatalogCartProvider products={products}>
        <div className="border-b border-neutral-200 bg-white">
          <Container className="flex min-h-16 items-center justify-between gap-3">
            <Link href="/loja" className="font-bold text-brand-dark hover:underline">Loja</Link>
            <CartLink />
          </Container>
        </div>
        <main className="min-h-[60vh] bg-[#f6f5f1]">{children}</main>
      </CatalogCartProvider>
    </PublicShell>
  );
}
