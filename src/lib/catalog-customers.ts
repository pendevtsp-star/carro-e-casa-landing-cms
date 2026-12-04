
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { buyerSchema, cnpjCharacters, isValidCnpj, repeatDetailsSchema, type PreviousOrder } from "@/lib/catalog-buyers";
import { deliveryKey, phoneDigits, type DeliveryRegion } from "@/lib/catalog";
import { prisma } from "@/lib/prisma";

import { catalogDeviceSeconds } from "@/lib/catalog-device-cookie";

const recoverySeconds = 15 * 60;
const randomToken = () => randomBytes(32).toString("base64url");
const digest = (token: string) => createHash("sha256").update(token).digest("hex");
const isToken = (token?: string): token is string => Boolean(token && /^[\w-]{43}$/.test(token));
const expires = (seconds: number) => new Date(Date.now() + seconds * 1000);

export class CatalogBuyerError extends Error {}

async function getDeviceCustomer(token?: string) {
  if (!isToken(token)) return null;
  const access = await prisma.catalogCustomerAccess.findUnique({
    where: { hash: digest(token), recovery: false, expiresAt: { gt: new Date() } },
    select: { customer: { select: { id: true, phone: true } } },
  });
  return access?.customer ?? null;
}

type OrderBuyerData = Pick<Prisma.CatalogOrderCreateInput, "buyerType" | "invoiceDelivery" | "repeatCustomer" | "repeatCnpj" | "repeatDetails">;

export async function prepareOrderBuyer(input: unknown, region: DeliveryRegion | null, token?: string): Promise<{
  data: OrderBuyerData;
  token?: string;
}> {
  const result = buyerSchema.safeParse(input);
  if (!result.success) {
    const cnpjError = result.error.issues.find(issue => issue.path.includes("cnpj") || issue.path.includes("email"));
    throw new CatalogBuyerError(cnpjError?.message ?? "Confira os dados de contato, entrega e nota fiscal.");
  }
  const { remember, ...buyer } = result.data;
  if ((region ? deliveryKey(region) : null) !== (buyer.address ? deliveryKey(buyer.address) : null)) {
    throw new CatalogBuyerError("Revise o endereço de entrega antes de preparar o pedido.");
  }
  const data: OrderBuyerData = {
    buyerType: buyer.company ? "COMPANY" : "PERSON",
    invoiceDelivery: buyer.company?.delivery,
  };
  if (!remember) return { data };
  data.repeatDetails = buyer;
  data.repeatCnpj = buyer.company?.cnpj;
  const current = await getDeviceCustomer(token);
  if (current?.phone === buyer.phone) {
    data.repeatCustomer = { connect: { id: current.id } };
    return { data };
  }

  const device = randomToken();
  data.repeatCustomer = {
    create: {
      phone: buyer.phone,
      access: { create: { hash: digest(device), expiresAt: expires(catalogDeviceSeconds) } },
    },
  };
  return { data, token: device };
}

const lookupSchema = z.object({ kind: z.enum(["PHONE", "CNPJ"]), value: z.string().max(32) });

export async function findPreviousOrders(query: unknown, token?: string): Promise<PreviousOrder[]> {
  const input = lookupSchema.safeParse(query);
  if (!input.success) return [];
  const customer = await getDeviceCustomer(token);
  if (!customer) return [];
  const { kind, value } = input.data;
  if (kind === "PHONE" && phoneDigits(value) !== customer.phone) return [];
  if (kind === "CNPJ" && !isValidCnpj(value)) return [];

  const rows = await prisma.catalogOrder.findMany({
    where: {
      repeatCustomerId: customer.id, status: "CONFIRMED",
      ...(kind === "CNPJ" ? { repeatCnpj: cnpjCharacters(value) } : {}),
    },
    select: { repeatDetails: true, payment: true, installments: true, code: true },
    distinct: ["repeatCnpj"],
    orderBy: [{ confirmedAt: "desc" }, { createdAt: "desc" }, { code: "asc" }],
    take: kind === "CNPJ" ? 1 : 10,
  });
  return rows.flatMap(({ repeatDetails, ...order }) => {
    const parsed = repeatDetailsSchema.safeParse(repeatDetails);
    return parsed.success ? [{ ...order, buyer: parsed.data }] : [];
  });
}

export async function createRecoveryLink(id: string) {
  const order = await prisma.catalogOrder.findFirst({
    where: { id, status: "CONFIRMED", repeatCustomerId: { not: null } },
    select: { repeatCustomerId: true },
  });
  if (!order?.repeatCustomerId) return null;
  const token = randomToken();
  await prisma.catalogCustomerAccess.create({
    data: { hash: digest(token), customerId: order.repeatCustomerId, expiresAt: expires(recoverySeconds), recovery: true },
  });
  return "/loja/recuperar#" + token;
}

export async function redeemRecoveryLink(token: string) {
  if (!isToken(token)) return null;
  return prisma.$transaction(async tx => {
    const hash = digest(token);
    const where = { hash, recovery: true, expiresAt: { gt: new Date() } };
    const access = await tx.catalogCustomerAccess.findUnique({ where, select: { customerId: true } });
    if (!access) return null;
    const consumed = await tx.catalogCustomerAccess.deleteMany({ where });
    if (!consumed.count) return null;
    const device = randomToken();
    await tx.catalogCustomerAccess.create({
      data: { hash: digest(device), customerId: access.customerId, expiresAt: expires(catalogDeviceSeconds) },
    });
    return device;
  });
}

export async function forgetCatalogDevice(token?: string) {
  if (isToken(token)) {
    await prisma.catalogCustomerAccess.deleteMany({ where: { hash: digest(token), recovery: false } });
  }
}
