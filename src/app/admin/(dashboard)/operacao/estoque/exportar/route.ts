import { requireCapability } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import { onlineAvailable } from "@/lib/store-stock";

function csvCell(value: string | number | null) {
  const text = String(value ?? "");
  const escaped = /^(?:\s*[=+\-@]|[\t\r\n])/.test(text) ? "'" + text : text;
  return '"' + escaped.replaceAll('"', '""') + '"';
}

export async function GET() {
  await requireCapability("manageStock");
  const products = await prisma.catalogProduct.findMany({
    where: { archivedAt: null, isKit: false }, orderBy: [{ name: "asc" }, { id: "asc" }],
    select: { code: true, barcode: true, name: true, inventoryUnit: true, active: true, stock: true, physicalStock: true, reservedStock: true },
  });
  const lines = [
    ["Código", "Código de barras", "Produto", "Unidade", "Quantidade", "Disponível online"],
    ...products.map(product => [product.code, product.barcode, product.name, product.inventoryUnit,
      product.physicalStock, product.active ? onlineAvailable(product) : 0]),
  ];
  return new Response("\uFEFF" + lines.map(line => line.map(csvCell).join(";")).join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="estoque-carro-e-casa.csv"',
      "Cache-Control": "private, no-store",
    },
  });
}
