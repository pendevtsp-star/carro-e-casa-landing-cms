
import type { Metadata } from "next";
import { Container } from "@/components/ui/container";
import { RecoverCatalogBuyer } from "@/components/catalog/recover-catalog-buyer";

export const metadata: Metadata = { title: "Recuperar dados | Carro & Casa", robots: { index: false, follow: false } };

export default function RecoverCatalogPage() {
  return (
    <Container className="py-8">
      <RecoverCatalogBuyer />
    </Container>
  );
}
