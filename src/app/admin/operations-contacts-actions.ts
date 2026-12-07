"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { FinanceResult } from "@/app/admin/finance-actions";
import { Prisma } from "@/generated/prisma/client";
import { requireCapability } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import { assignDeliveryCarrier, carriersPath } from "@/lib/store-carriers";
import { purchasesPath } from "@/lib/store-finance";
import { assignPurchaseCarrier } from "@/lib/store-purchases";
import { StoreError } from "@/lib/store-stock";
import { saveTeamProfile, teamPath } from "@/lib/store-team";
import { formString } from "@/lib/utils";

const id = z.string().regex(/^[a-z0-9]{1,64}$/i, "Identificação inválida.");
const version = z.iso.datetime();
const text = (form: FormData, key: string, max: number) => z.string().max(max, "Confira o tamanho dos campos.").parse(formString(form, key).trim());

function optionalContact(form: FormData) {
  const phone = text(form, "phone", 30);
  if (phone && (!/^\+?[\d ()-]+$/.test(phone) || !/^\d{10,11}$/.test(phone.replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "")))) {
    throw new StoreError("Informe um telefone com DDD.");
  }
  const email = text(form, "email", 254);
  return { phone: phone || null, email: email ? z.email("Informe um e-mail válido.").parse(email) : null };
}

function actionError(error: unknown): FinanceResult {
  if (error instanceof StoreError) return { error: error.message };
  if (error instanceof z.ZodError) return { error: error.issues[0]?.message ?? "Confira os dados informados." };
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return { error: "Já existe uma transportadora com esse documento." };
  console.error("Cadastros da operação", error);
  return { error: "Não foi possível salvar. Confira os dados e tente novamente." };
}

export async function saveCarrierAction(_state: FinanceResult, form: FormData): Promise<FinanceResult> {
  await requireCapability("manageStore");
  try {
    const key = formString(form, "id");
    const name = z.string().min(2, "Informe o nome da transportadora.").parse(text(form, "name", 150));
    const taxId = text(form, "taxId", 30).replace(/[.\/\-\s]/g, "").toUpperCase();
    if (taxId && !/^(?:\d{11}|[A-Z0-9]{12}\d{2})$/.test(taxId)) throw new StoreError("Confira o CPF ou CNPJ informado.");
    const data = { name, taxId: taxId || null, contact: text(form, "contact", 120) || null, ...optionalContact(form), active: form.get("active") === "on" };
    if (key) {
      const result = await prisma.storeCarrier.updateMany({
        where: { id: id.parse(key), updatedAt: new Date(version.parse(formString(form, "version"))) }, data,
      });
      if (!result.count) throw new StoreError("A ficha mudou. Confira os dados antes de salvar.");
    } else {
      await prisma.storeCarrier.create({ data });
    }
  } catch (error) { return actionError(error); }
  revalidatePath(carriersPath);
  revalidatePath("/admin/pedidos");
  revalidatePath(purchasesPath, "layout");
  revalidatePath("/admin/imprimir/compra/[id]", "page");
  return { success: "Transportadora salva." };
}

export async function saveTeamProfileAction(_state: FinanceResult, form: FormData): Promise<FinanceResult> {
  const actor = await requireCapability("manageUsers");
  try {
    const key = formString(form, "id");
    await saveTeamProfile({
      id: key ? id.parse(key) : undefined, version: key ? version.parse(formString(form, "version")) : undefined,
      name: text(form, "name", 120), jobTitle: text(form, "jobTitle", 100) || null, ...optionalContact(form), active: form.get("active") === "on",
    }, actor.role);
  } catch (error) { return actionError(error); }
  revalidatePath(teamPath);
  revalidatePath("/admin/usuarios");
  return { success: "Ficha da equipe salva." };
}

export async function assignDeliveryCarrierAction(_state: FinanceResult, form: FormData): Promise<FinanceResult> {
  await requireCapability("manageOrders");
  try {
    const requested = formString(form, "carrierId");
    const previous = formString(form, "previousCarrierId");
    await assignDeliveryCarrier(id.parse(formString(form, "id")), requested ? id.parse(requested) : null, previous ? id.parse(previous) : null);
  } catch (error) { return actionError(error); }
  revalidatePath("/admin/pedidos");
  revalidatePath(carriersPath);
  return { success: "Transportadora da entrega atualizada." };
}

export async function assignPurchaseCarrierAction(_state: FinanceResult, form: FormData): Promise<FinanceResult> {
  await requireCapability("manageStore");
  try {
    const requested = formString(form, "carrierId");
    await assignPurchaseCarrier(id.parse(formString(form, "id")), requested ? id.parse(requested) : null, version.parse(formString(form, "version")));
  } catch (error) { return actionError(error); }
  revalidatePath(purchasesPath, "layout");
  revalidatePath("/admin/imprimir/compra/[id]", "page");
  revalidatePath(carriersPath);
  return { success: "Transportadora da compra atualizada." };
}
