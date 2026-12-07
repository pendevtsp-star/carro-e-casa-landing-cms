import { toBuffer } from "@bwip-js/node";
import type { ProductLabel } from "@/components/admin/product-barcode";

export async function productLabel(product: { id: string; name: string; code: string; barcode: string | null }): Promise<ProductLabel | null> {
  const code = product.barcode || product.code;
  if (!/^[A-Z0-9_-]{1,40}$/i.test(code)) return null;
  const barcode = await toBuffer({ bcid: "code128", text: code, height: 12, scale: 3, paddingwidth: 10, backgroundcolor: "FFFFFF" });
  return { id: product.id, name: product.name, code, src: "data:image/png;base64," + barcode.toString("base64") };
}
