"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireCapability } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@/generated/prisma/client";
import { formString } from "@/lib/utils";

const path = "/admin/operacao/clientes";
const customerSelect = { id: true, name: true, phone: true } as const;

export async function searchStoreCustomers(query: string) {
  await requireCapability("operateCounter");
  if (typeof query !== "string") return [];
  const term = query.trim().slice(0, 120);
  const digits = term.replace(/\D/g, "");
  if (term.length < 2) return [];
  return prisma.storeCustomer.findMany({
    where: { active: true, OR: [
      { name: { contains: term, mode: "insensitive" } },
      ...(digits.length >= 2 ? [{ phone: { contains: digits } }, { taxId: { contains: digits } }, { hiperCode: digits }] : []),
    ] },
    select: customerSelect, orderBy: { name: "asc" }, take: 10,
  });
}

export async function saveStoreCustomer(form: FormData) {
  await requireCapability("operateCounter");
  const rawId = formString(form, "id");
  const digits = formString(form, "phone").replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "");
  const result = z.object({
    id: z.string().regex(/^[a-z0-9]{1,64}$/i).optional(),
    name: z.string().trim().min(2, "Informe o nome do cliente.").max(120),
    phone: z.string().regex(/^[1-9]\d{9,10}$/, "Informe um telefone válido com DDD.").nullable(),
    email: z.email("Informe um e-mail válido.").max(254).optional(),
  }).safeParse({ id: rawId || undefined, name: formString(form, "name"), phone: digits || null, email: formString(form, "email").trim() || undefined });
  if (!result.success) return { error: result.error.issues[0]?.message ?? "Confira os dados do cliente." };
  const { id, email, ...data } = result.data;
  try {
    if (!id && data.phone && await prisma.storeCustomer.findFirst({ where: { phone: data.phone, active: true }, select: { id: true } })) {
      return { error: "Já existe um cliente com este telefone. Busque o cadastro existente." };
    }
    const customer = id
      ? await prisma.storeCustomer.update({ where: { id }, data: { ...data, email: email ?? null }, select: customerSelect })
      : await prisma.storeCustomer.create({ data: { ...data, email }, select: customerSelect });
    revalidatePath(path);
    return { customer };
  } catch (error) {
    return { error: error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002"
      ? "Já existe um cliente com este telefone. Busque o cadastro existente." : "Não foi possível salvar o cadastro. Confira e tente novamente." };
  }
}
