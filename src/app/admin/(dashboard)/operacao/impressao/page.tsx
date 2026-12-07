import { Printer } from "lucide-react";
import { AdminPage } from "@/components/admin/admin-page";
import { StoreReceiptForm } from "@/components/admin/store-receipt-form";
import { Button } from "@/components/ui/button";
import { requireCapability } from "@/lib/admin-auth";
import { getStoreReceiptSettings } from "@/lib/store-receipts";

export default async function ReceiptSettingsPage() {
  await requireCapability("manageStore");
  const settings = await getStoreReceiptSettings();
  return <AdminPage title="Impressão" appearance={{ tone: "sky", icon: Printer }} description="Configure o comprovante não fiscal de venda e a largura da bobina."
    actions={<Button href="/admin/imprimir/teste/modelo" variant="secondary"><Printer className="size-4" aria-hidden /> Ver impressão de teste</Button>}>
    <StoreReceiptForm settings={settings} />
  </AdminPage>;
}
