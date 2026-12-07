import { formatPhone } from "@/lib/catalog";
import { prisma } from "@/lib/prisma";

export async function getStoreReceiptSettings() {
  const configured = await prisma.storeReceiptSetting.findUnique({ where: { id: "main" } });
  if (configured) return configured;
  const site = await prisma.siteSetting.findUnique({
    where: { id: "main" }, select: { businessName: true, address: true, whatsappNumber: true },
  });
  return {
    id: "main", name: site?.businessName ?? "Carro & Casa", taxNumber: "",
    address: site?.address ?? "", phone: formatPhone(site?.whatsappNumber ?? ""),
    footer: "", paperWidth: 80, showCode: true, showSeller: true,
  };
}
