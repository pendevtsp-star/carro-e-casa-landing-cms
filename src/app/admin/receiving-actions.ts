"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireCapability } from "@/lib/admin-auth";
import { parseCents } from "@/lib/catalog-admin-input";
import { prisma } from "@/lib/prisma";
import { receiveGoods } from "@/lib/store-receiving";
import { maxInvoiceSize, parseGoodsInvoice } from "@/lib/store-receiving-xml";
import { maxPhysicalStock, StoreError } from "@/lib/store-stock";
import { formString } from "@/lib/utils";

async function readInvoice(form: FormData) {
  const file = form.get("xml");
  if (!(file instanceof File) || !file.size || file.size > maxInvoiceSize) throw new StoreError("Escolha o arquivo XML de até 4 MB.");
  return parseGoodsInvoice(await file.text());
}

export async function previewGoodsReceipt(form: FormData) {
  await requireCapability("manageStock");
  try {
    const invoice = await readInvoice(form);
    const already = await prisma.storeGoodsReceipt.findUnique({ where: { key: invoice.key }, select: { key: true } });
    if (already) throw new StoreError("Esta nota já foi registrada no estoque.");
    return { invoice };
  } catch (error) {
    return { error: error instanceof StoreError ? error.message : "Não foi possível abrir o XML." };
  }
}

export async function confirmGoodsReceipt(form: FormData) {
  const user = await requireCapability("manageStock");
  try {
    const invoice = await readInvoice(form);
    const counts = invoice.lines.map(({ item }) => {
      const raw = formString(form, "quantity-" + item);
      const quantity = /^\d{1,7}$/.test(raw) ? Number(raw) : -1;
      if (quantity < 0 || quantity > maxPhysicalStock) throw new StoreError("Informe a quantidade física do item " + item + ".");
      const code = z.string().trim().max(120).parse(formString(form, "product-" + item));
      const cost = formString(form, "cost-" + item);
      return { item, code, quantity, unitCost: cost ? parseCents(cost, "o custo do item " + item) : null };
    });
    const requested = formString(form, "purchaseId");
    const purchaseId = requested ? z.string().regex(/^[a-z0-9]{1,64}$/i).parse(requested) : undefined;
    if (!await receiveGoods(invoice, counts, user.name, purchaseId)) throw new StoreError("Esta nota já foi registrada no estoque.");
  } catch (error) {
    return { error: error instanceof StoreError ? error.message : "Não foi possível registrar a entrada. Confira os itens e tente novamente." };
  }
  for (const path of ["entradas", "estoque", "markup", "balcao", "saude", "compras", "contas"]) revalidatePath("/admin/operacao/" + path, "layout");
  return { saved: true };
}
