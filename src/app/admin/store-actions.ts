"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireCapability } from "@/lib/admin-auth";
import { maxCartLines, maxCardInstallments, maxQuantity, phoneDigits } from "@/lib/catalog";
import { parseCents } from "@/lib/catalog-admin-input";
import { CatalogError } from "@/lib/catalog-orders";
import { prisma } from "@/lib/prisma";
import { maxInventoryFileBytes, maxInventoryRows, readInventoryFile } from "@/lib/store-inventory-file";
import { storePayments } from "@/lib/store-labels";
import { closeStoreCash, openStoreCash, recordCounterSale, returnCounterSale } from "@/lib/store-operations";
import { maxPhysicalStock, savePhysicalCounts, StoreError } from "@/lib/store-stock";
import { calculatePricing, parsePricingPercentage } from "@/lib/store-pricing";
import { cancelStoreQuote, orderPath, quoteExpired, reserveStoreQuote, saveStoreQuote } from "@/lib/store-quotes";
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
  revalidatePath("/admin/operacao/saude");
  revalidatePath("/admin/operacao/clientes");
  revalidatePath(orderPath, "layout");
  revalidatePath("/admin/operacao/relatorios");
  revalidatePath("/admin/catalogo", "layout");
  revalidatePath("/admin/pedidos");
  revalidatePath("/loja", "layout");
  revalidatePath("/catalogo", "layout");
  revalidatePath("/");
}

export async function openCashAction(_state: Result, form: FormData): Promise<Result> {
  const operator = await requireCapability("manageCash");
  try {
    await openStoreCash(parseCents(formString(form, "openingCash"), "o valor inicial"), operator.name);
  } catch (error) {
    return { error: message(error) };
  }
  refreshStore();
  redirect(cashPage + "?saved=1");
}

export async function closeCashAction(_state: Result, form: FormData): Promise<Result> {
  const operator = await requireCapability("manageCash");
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
  const operator = await requireCapability("operateCounter");
  let saleId: string;
  try {
    const quoteId = formString(form, "quoteId");
    const items = quoteId ? [] : cart.parse(JSON.parse(formString(form, "items") || "[]"));
    const payment = z.enum(storePayments, "Escolha uma forma de pagamento.").parse(formString(form, "payment"));
    const rawInstallments = formString(form, "installments");
    const sale = await recordCounterSale({
      items, payment, quoteId: quoteId ? id.parse(quoteId) : undefined,
      customerId: formString(form, "customerId") ? id.parse(formString(form, "customerId")) : undefined,
      quoteVersion: quoteId ? z.iso.datetime().parse(formString(form, "quoteVersion")) : undefined,
      sessionId: id.parse(formString(form, "sessionId")),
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
  revalidatePath("/admin/operacao/orcamentos");
  redirect(counterPage + "?venda=" + saleId);
}

export async function returnSaleAction(_state: Result, form: FormData): Promise<Result> {
  const operator = await requireCapability("manageCash");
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
  const operator = await requireCapability("manageStock");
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
  await requireCapability("manageStock");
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
  const operator = await requireCapability("manageStock");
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

const quotePage = "/admin/operacao/orcamentos";
const pricingPage = "/admin/operacao/markup";
const printPage = "/admin/operacao/impressao";

export async function saveQuoteAction(_state: Result, form: FormData): Promise<Result> {
  const operator = await requireCapability("operateCounter");
  let savedId: string;
  const reserve = formString(form, "reserve") === "1";
  try {
    const phone = phoneDigits(formString(form, "phone"));
    if (phone && !/^\d{10,11}$/.test(phone)) throw new StoreError("Informe o telefone com DDD.");
    const date = reserve ? "" : formString(form, "validUntil");
    const validUntil = date ? new Date(z.iso.date().parse(date) + "T00:00:00.000Z") : null;
    if (quoteExpired(validUntil)) throw new StoreError("Informe uma validade de hoje em diante.");
    const quoteId = formString(form, "quoteId");
    const quote = await saveStoreQuote({
      id: quoteId ? id.parse(quoteId) : undefined,
      expectedVersion: quoteId ? z.iso.datetime().parse(formString(form, "quoteVersion")) : undefined,
      reserve,
      requestId: z.uuid().parse(formString(form, "requestId")),
      items: cart.parse(JSON.parse(formString(form, "items") || "[]")),
      customer: z.string().trim().max(120).parse(formString(form, "customer")) || null,
      phone: phone || null, validUntil,
      paymentNote: z.string().trim().max(140).parse(formString(form, "paymentNote")) || null,
      notes: z.string().trim().max(600).parse(formString(form, "notes")) || null,
      discount: parseCents(formString(form, "discount") || "0", "o desconto"),
      deliveryFee: parseCents(formString(form, "deliveryFee") || "0", "o frete"),
    }, operator.name);
    savedId = quote.id;
  } catch (error) {
    return { error: message(error) };
  }
  revalidatePath(quotePage);
  if (reserve) refreshStore();
  redirect((reserve ? orderPath : quotePage) + "/" + savedId + "?saved=1");
}

export async function reserveQuoteAction(_state: Result, form: FormData): Promise<Result> {
  await requireCapability("operateCounter");
  let savedId: string;
  try {
    const quote = await reserveStoreQuote(id.parse(formString(form, "quoteId")), z.iso.datetime().parse(formString(form, "quoteVersion")));
    savedId = quote.id;
  } catch (error) {
    return { error: message(error) };
  }
  refreshStore();
  revalidatePath(quotePage, "layout");
  redirect(orderPath + "/" + savedId + "?saved=1");
}

export async function cancelQuoteAction(_state: Result, form: FormData): Promise<Result> {
  await requireCapability("operateCounter");
  try {
    const released = await cancelStoreQuote(id.parse(formString(form, "quoteId")), z.iso.datetime().parse(formString(form, "quoteVersion")));
    if (released) refreshStore();
  } catch (error) {
    return { error: message(error) };
  }
  revalidatePath(quotePage);
  revalidatePath(quotePage + "/" + formString(form, "quoteId"));
  return { saved: true };
}

export async function saveReceiptSettingsAction(_state: Result, form: FormData): Promise<Result> {
  await requireCapability("manageStore");
  try {
    const data = {
      name: z.string().trim().min(1, "Informe o nome que aparece no comprovante.").max(100).parse(formString(form, "name")),
      taxNumber: z.string().trim().max(30).parse(formString(form, "taxNumber")),
      address: z.string().trim().max(250).parse(formString(form, "address")),
      phone: z.string().trim().max(45).parse(formString(form, "phone")),
      footer: z.string().trim().max(300).parse(formString(form, "footer")),
      paperWidth: Number(z.enum(["58", "80"]).parse(formString(form, "paperWidth"))),
      showCode: form.get("showCode") === "on", showSeller: form.get("showSeller") === "on",
    };
    await prisma.storeReceiptSetting.upsert({ where: { id: "main" }, create: data, update: data });
  } catch (error) {
    return { error: message(error) };
  }
  revalidatePath(printPage);
  return { saved: true };
}

export async function saveMarkupAction(_state: Result, form: FormData): Promise<Result> {
  const operator = await requireCapability("manageStore");
  try {
    const productId = id.parse(formString(form, "productId"));
    const expectedPrice = z.coerce.number().int().positive().parse(formString(form, "expectedPrice"));
    const expectedVersion = formString(form, "pricingVersion");
    const percentage = (name: string) => parsePricingPercentage(formString(form, name));
    const values = {
      purchaseCost: parseCents(formString(form, "purchaseCost"), "o custo de compra"),
      purchaseFees: parseCents(formString(form, "purchaseFees") || "0", "as despesas de compra"),
      overhead: percentage("overhead"), taxes: percentage("taxes"), sellingFees: percentage("sellingFees"),
      profitMargin: percentage("profitMargin"),
    };
    const calculation = calculatePricing(values);
    if (!calculation || values.purchaseCost <= 0) {
      throw new StoreError("Informe um custo positivo e percentuais válidos. As despesas e a margem precisam somar menos de 100%.");
    }
    const apply = formString(form, "publish") === "yes";
    if (apply && calculation.suggested > 99_999_999) throw new StoreError("O preço sugerido excede o limite do cadastro.");
    await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT "id" FROM "CatalogProduct" WHERE "id" = ${productId} FOR UPDATE`;
      const product = await tx.catalogProduct.findUnique({ where: { id: productId, archivedAt: null }, include: { pricing: true } });
      if (!product || product.price !== expectedPrice || (product.pricing?.updatedAt.toISOString() ?? "") !== expectedVersion) {
        throw new StoreError("O produto mudou. Abra o cálculo atualizado antes de salvar.");
      }
      if (apply && product.promotionPrice !== null && product.promotionPrice >= calculation.suggested) {
        throw new StoreError("Revise a promoção cadastrada antes de aplicar um preço menor ou igual ao promocional.");
      }
      const data = { ...values, updatedBy: operator.name };
      await tx.storeProductPricing.upsert({ where: { productId }, create: { ...data, productId }, update: data });
      if (apply) await tx.catalogProduct.update({ where: { id: productId }, data: { price: calculation.suggested } });
    });
  } catch (error) {
    return { error: message(error) };
  }
  refreshStore();
  revalidatePath(pricingPage);
  return { saved: true };
}
