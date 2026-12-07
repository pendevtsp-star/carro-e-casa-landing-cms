"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireCapability } from "@/lib/admin-auth";
import { maxCartLines, maxCardInstallments, maxQuantity } from "@/lib/catalog";
import { parseCents } from "@/lib/catalog-admin-input";
import { CatalogError } from "@/lib/catalog-orders";
import { prisma } from "@/lib/prisma";
import { maxInventoryFileBytes, maxInventoryRows, readInventoryFile } from "@/lib/store-inventory-file";
import { storePayments } from "@/lib/store-labels";
import { closeStoreCash, findCounterProducts, openStoreCash, recordCounterSale, returnCounterSale } from "@/lib/store-operations";
import { maxPhysicalStock, savePhysicalCounts, StoreError } from "@/lib/store-stock";
import { formString } from "@/lib/utils";

const cashPage = "/admin/operacao/caixa";
const counterPage = "/admin/operacao/balcao";
const stockPage = "/admin/operacao/estoque";

const id = z.string().regex(/^[a-z0-9]{1,64}$/i, "Identificação inválida. Atualize a página.");
const quantity = z.number().int().min(0).max(maxPhysicalStock);
const reason = z.string().trim().min(2, "Informe o motivo da operação.").max(160);
const count = z.object({ id, expected: z.number().int().min(0).max(2_147_483_647).nullable(), quantity });
const cart = z.array(z.object({
  id, quantity: z.number().int().min(1).max(maxQuantity),
  expectedPrice: z.number().int().positive().max(99_999_999),
})).min(1, "Adicione pelo menos um produto.").max(maxCartLines)
  .refine(items => new Set(items.map(item => item.id)).size === items.length, "Confira os itens da venda.");

type Result = { error?: string; saved?: boolean };
type PreviewRow = {
  line: number; label: string; quantity: number | null; item?: { id: string; name: string; code: string; expected: number | null };
  error?: string;
};

function message(error: unknown) {
  if (error instanceof StoreError || error instanceof CatalogError) return error.message;
  if (error instanceof z.ZodError) return error.issues[0]?.message ?? "Confira os dados.";
  console.error("Operação da loja", error);
  return "Não foi possível concluir. Confira os dados e tente novamente.";
}

function refreshStore() {
  revalidatePath(counterPage);
  revalidatePath(cashPage);
  revalidatePath(stockPage);
  revalidatePath("/admin/catalogo", "layout");
  revalidatePath("/admin/pedidos");
  revalidatePath("/loja", "layout");
  revalidatePath("/catalogo", "layout");
  revalidatePath("/");
}

export async function searchCounterAction(value: unknown) {
  await requireCapability("manageStore");
  const parsed = z.string().trim().min(1).max(120).safeParse(value);
  return parsed.success ? findCounterProducts(parsed.data) : { exact: false, products: [] };
}

export async function openCashAction(_state: Result, form: FormData): Promise<Result> {
  const operator = await requireCapability("manageStore");
  try {
    await openStoreCash(parseCents(formString(form, "openingCash"), "o valor inicial"), operator.name);
  } catch (error) {
    return { error: message(error) };
  }
  refreshStore();
  redirect(cashPage + "?saved=1");
}

export async function closeCashAction(_state: Result, form: FormData): Promise<Result> {
  const operator = await requireCapability("manageStore");
  try {
    await closeStoreCash(id.parse(formString(form, "sessionId")),
      parseCents(formString(form, "countedCash"), "o dinheiro contado"), operator.name);
  } catch (error) {
    return { error: message(error) };
  }
  refreshStore();
  redirect(cashPage + "?saved=1");
}

export async function counterSaleAction(_state: Result, form: FormData): Promise<Result> {
  const operator = await requireCapability("manageStore");
  let saleId: string;
  try {
    const items = cart.parse(JSON.parse(formString(form, "items") || "[]"));
    const payment = z.enum(storePayments, "Escolha uma forma de pagamento.").parse(formString(form, "payment"));
    const rawInstallments = formString(form, "installments");
    const sale = await recordCounterSale({
      items, payment, sessionId: id.parse(formString(form, "sessionId")),
      requestId: z.uuid().parse(formString(form, "requestId")),
      installments: rawInstallments && rawInstallments !== "1" ? z.coerce.number().int().min(2).max(maxCardInstallments).parse(rawInstallments) : null,
      discount: parseCents(formString(form, "discount") || "0", "o desconto"),
      cashReceived: payment === "CASH" ? parseCents(formString(form, "cashReceived"), "o valor recebido") : null,
    }, operator.name);
    saleId = sale.id;
  } catch (error) {
    return { error: message(error) };
  }
  refreshStore();
  redirect(counterPage + "?venda=" + saleId);
}

export async function returnSaleAction(_state: Result, form: FormData): Promise<Result> {
  const operator = await requireCapability("manageStore");
  try {
    await returnCounterSale(id.parse(formString(form, "saleId")), id.parse(formString(form, "sessionId")),
      reason.parse(formString(form, "reason")), operator.name);
  } catch (error) {
    return { error: message(error) };
  }
  refreshStore();
  return { saved: true };
}

export async function countStockAction(_state: Result, form: FormData): Promise<Result> {
  const operator = await requireCapability("manageStore");
  try {
    const expected = formString(form, "expected");
    const rawQuantity = formString(form, "quantity");
    const physicalCount = count.parse({
      id: formString(form, "id"), expected: expected === "null" ? null : Number(expected),
      quantity: /^\d+$/.test(rawQuantity) ? Number(rawQuantity) : NaN,
    });
    await savePhysicalCounts([physicalCount], reason.parse(formString(form, "reason")), operator.name);
  } catch (error) {
    return { error: message(error) };
  }
  refreshStore();
  return { saved: true };
}

export async function previewStockFileAction(raw: unknown): Promise<{ rows: PreviewRow[]; error?: string }> {
  await requireCapability("manageStore");
  try {
    if (typeof raw !== "string" || Buffer.byteLength(raw, "utf8") > maxInventoryFileBytes) {
      throw new StoreError("Escolha um arquivo CSV de até 512 KB.");
    }
    const rows = readInventoryFile(raw);
    const values = [...new Set(rows.flatMap(row => row.identifiers))];
    const products = await prisma.catalogProduct.findMany({
      where: { archivedAt: null, isKit: false, OR: [{ code: { in: values } }, { barcode: { in: values } }] },
      select: { id: true, code: true, barcode: true, name: true, physicalStock: true },
    });
    const productsByCode = new Map<string, typeof products>();
    for (const product of products) {
      for (const key of new Set([product.code, ...(product.barcode ? [product.barcode] : [])])) {
        productsByCode.set(key, [...(productsByCode.get(key) ?? []), product]);
      }
    }
    const prepared = rows.map(({ quantity, identifiers, label, line }): PreviewRow => {
      if (quantity === null) return { quantity, line, label, error: "Quantidade inválida" };
      const matches = new Set(identifiers.flatMap(key => productsByCode.get(key) ?? []));
      if (matches.size !== 1) return { quantity, line, label,
        error: matches.size ? "Códigos indicam produtos diferentes" : "Produto não encontrado" };
      const item = [...matches][0];
      return { quantity, label, line, item: { id: item.id, name: item.name, code: item.code, expected: item.physicalStock } };
    });
    const repetitions = new Map<string, number>();
    for (const row of prepared) if (row.item) repetitions.set(row.item.id, (repetitions.get(row.item.id) ?? 0) + 1);
    return { rows: prepared.map(row => row.item && (repetitions.get(row.item.id) ?? 0) > 1
      ? { ...row, error: "Produto repetido na planilha" } : row) };
  } catch (error) {
    return { rows: [], error: message(error) };
  }
}

export async function applyStockFileAction(raw: unknown) {
  const operator = await requireCapability("manageStore");
  try {
    const counts = z.array(count).min(1, "Selecione os produtos que deseja atualizar.").max(maxInventoryRows)
      .refine(values => new Set(values.map(value => value.id)).size === values.length, "Há produtos repetidos na conferência.").parse(raw);
    await savePhysicalCounts(counts, "Conferência por planilha", operator.name);
  } catch (error) {
    return { error: message(error) };
  }
  refreshStore();
  return { saved: true };
}
