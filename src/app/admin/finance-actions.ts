"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { requireCapability } from "@/lib/admin-auth";
import { carriersPath } from "@/lib/store-carriers";
import { parseCents } from "@/lib/catalog-admin-input";
import { CatalogError, recordCatalogPayment } from "@/lib/catalog-orders";
import { prisma } from "@/lib/prisma";
import {
  accountsPath, suppliersPath, purchasesPath, reportsPath, cancelAccount, createAccount, editAccount, reverseSettlement, settleAccount, settlementMethods,
} from "@/lib/store-finance";
import { changePurchase, savePurchase } from "@/lib/store-purchases";
import { StoreError } from "@/lib/store-stock";
import { formString } from "@/lib/utils";

export type FinanceResult = { error?: string; success?: string };
const methods = z.enum(Object.keys(settlementMethods) as (keyof typeof settlementMethods)[]);
const identifier = z.string().regex(/^[a-z0-9]{1,64}$/i, "Identificação inválida.");
const date = (value: string) => new Date(z.iso.date("Informe uma data válida.").parse(value) + "T00:00:00.000Z");
const text = (form: FormData, name: string, length: number) => z.string().max(length).parse(formString(form, name).trim());
const reason = (form: FormData) => z.string().trim().min(3, "Informe o motivo.").max(180).parse(formString(form, "reason"));

function errorResult(error: unknown): FinanceResult {
  if (error instanceof StoreError || error instanceof CatalogError) return { error: error.message };
  if (error instanceof z.ZodError) return { error: error.issues[0]?.message ?? "Confira os dados informados." };
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return { error: "Já existe um registro com esses dados." };
  console.error("Operação financeira ou de compras", error);
  return { error: "Não foi possível concluir. Confira os dados e tente novamente." };
}

function revalidateFinance() {
  for (const path of [accountsPath, purchasesPath, reportsPath]) revalidatePath(path, "layout");
}

export async function saveSupplierAction(_state: FinanceResult, form: FormData): Promise<FinanceResult> {
  await requireCapability("manageStore");
  try {
    const name = z.string().min(2, "Informe o nome do fornecedor.").parse(text(form, "name", 150));
    const rawTaxId = text(form, "taxId", 30).toUpperCase().replace(/[.\/\-\s]/g, "");
    if (rawTaxId && !/^(?:\d{11}|[A-Z0-9]{12}\d{2})$/.test(rawTaxId)) throw new StoreError("Confira o CPF ou CNPJ informado.");
    const phone = text(form, "phone", 30);
    if (phone && !/^\+?[\d ()-]{8,30}$/.test(phone)) throw new StoreError("Confira o telefone informado.");
    const email = text(form, "email", 254);
    const id = formString(form, "id");
    const data = { name, taxId: rawTaxId || null, contact: text(form, "contact", 120) || null, phone: phone || null,
      email: email ? z.email("Confira o e-mail informado.").parse(email) : null, active: form.get("active") === "on" };
    if (id) await prisma.storeSupplier.update({ where: { id: identifier.parse(id) }, data });
    else await prisma.storeSupplier.create({ data });
  } catch (error) { return errorResult(error); }
  revalidatePath(suppliersPath);
  revalidateFinance();
  return { success: "Fornecedor salvo." };
}

export async function newAccountAction(_state: FinanceResult, form: FormData): Promise<FinanceResult> {
  const user = await requireCapability("manageStore");
  let accountId: string;
  try {
    const receiptKey = formString(form, "nota");
    const supplierId = formString(form, "supplierId");
    const customerId = formString(form, "customerId");
    const account = await createAccount({
      requestId: z.uuid().parse(formString(form, "requestId")),
      direction: z.enum(["PAYABLE", "RECEIVABLE"]).parse(formString(form, "direction")),
      description: text(form, "description", 160), counterparty: text(form, "counterparty", 150),
      dueDate: date(formString(form, "dueDate")), amount: receiptKey ? 0 : parseCents(formString(form, "amount"), "o valor"),
      receiptKey: receiptKey ? z.string().regex(/^[A-Z0-9]{44}$/).parse(receiptKey) : undefined,
      supplierId: supplierId ? identifier.parse(supplierId) : undefined, customerId: customerId ? identifier.parse(customerId) : undefined,
    }, user.name);
    accountId = account.id;
  } catch (error) { return errorResult(error); }
  revalidateFinance();
  revalidatePath("/admin/operacao/entradas");
  redirect(accountsPath + "/" + accountId + "?saved=1");
}

export async function updateAccountAction(_state: FinanceResult, form: FormData): Promise<FinanceResult> {
  const user = await requireCapability("manageStore");
  try {
    const id = identifier.parse(formString(form, "id"));
    const operation = z.enum(["update", "settle", "reverse", "cancel"]).parse(formString(form, "operation"));
    if (operation === "update") {
      const amount = formString(form, "amount");
      await editAccount(id, { description: z.string().min(2, "Informe a descrição.").parse(text(form, "description", 160)),
        dueDate: date(formString(form, "dueDate")), amount: amount ? parseCents(amount, "o novo valor") : undefined });
    } else if (operation === "settle") {
      await settleAccount({
        id, requestId: z.uuid().parse(formString(form, "requestId")), amount: parseCents(formString(form, "amount"), "o valor da baixa"),
        settledOn: date(formString(form, "settledOn")), method: methods.parse(formString(form, "method")),
      }, user.name);
    } else if (operation === "reverse") {
      await reverseSettlement(id, identifier.parse(formString(form, "paymentId")), reason(form), user.name);
    } else {
      await cancelAccount(id, reason(form), user.name);
    }
    revalidateFinance();
    return { success: { update: "Conta atualizada.", settle: "Baixa registrada.", reverse: "Baixa estornada.", cancel: "Conta cancelada." }[operation] };
  } catch (error) { return errorResult(error); }
}

export async function receiveOnlineAccountAction(_state: FinanceResult, form: FormData): Promise<FinanceResult> {
  await requireCapability("manageOrders");
  try {
    await recordCatalogPayment(identifier.parse(formString(form, "orderId")), true);
  } catch (error) { return errorResult(error); }
  revalidateFinance();
  revalidatePath("/admin/pedidos");
  revalidatePath("/admin/operacao/saude");
  revalidatePath("/admin");
  return { success: "Pagamento do pedido online registrado." };
}

export async function savePurchaseAction(_state: FinanceResult, form: FormData): Promise<FinanceResult> {
  const user = await requireCapability("manageStore");
  let purchaseId: string;
  try {
    const rawId = formString(form, "id");
    const quantities = form.getAll("quantity");
    const costs = form.getAll("cost");
    const lines = z.array(z.object({
      productId: identifier, quantity: z.number().int().min(1).max(1_000_000), unitCost: z.number().int().min(0).max(99_999_999),
    })).min(1, "Inclua pelo menos um produto.").max(100).parse(form.getAll("productId").map((productId, index) => ({
      productId, quantity: Number(quantities[index]), unitCost: parseCents(String(costs[index] ?? ""), "o custo unitário"),
    })));
    const expected = formString(form, "expectedOn");
    const carrier = formString(form, "carrierId");
    const result = await savePurchase({
      id: rawId ? identifier.parse(rawId) : undefined, version: formString(form, "version"),
      requestId: z.uuid().parse(formString(form, "requestId")), supplierId: identifier.parse(formString(form, "supplierId")),
      carrierId: form.has("carrierId") ? (carrier ? identifier.parse(carrier) : null) : undefined,
      expectedOn: expected ? date(expected) : null, notes: text(form, "notes", 600) || null, lines,
    }, user.name);
    purchaseId = result.id;
  } catch (error) { return errorResult(error); }
  revalidateFinance();
  revalidatePath(carriersPath);
  redirect(purchasesPath + "/" + purchaseId + "?saved=1");
}

export async function changePurchaseAction(_state: FinanceResult, form: FormData): Promise<FinanceResult> {
  await requireCapability("manageStore");
  try {
    const next = z.enum(["ORDERED", "CANCELED", "CLOSED"]).parse(formString(form, "status"));
    await changePurchase(identifier.parse(formString(form, "id")), next, z.iso.datetime().parse(formString(form, "version")),
      next === "ORDERED" ? undefined : reason(form));
    revalidateFinance();
    revalidatePath("/admin/operacao/entradas");
    return { success: next === "ORDERED" ? "Pedido registrado como enviado." : "Pedido encerrado." };
  } catch (error) { return errorResult(error); }
}
