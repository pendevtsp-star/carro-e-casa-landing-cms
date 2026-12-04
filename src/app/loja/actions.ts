
"use server";

import { cookies } from "next/headers";
import { CatalogError, checkCouponForCustomer, submitCatalogOrder } from "@/lib/catalog-orders";
import {
  CatalogBuyerError, findPreviousOrders, forgetCatalogDevice, redeemRecoveryLink,
} from "@/lib/catalog-customers";
import { getSiteSetting } from "@/lib/content";

import { catalogDeviceCookie, catalogDeviceCookieOptions, catalogDeviceSeconds } from "@/lib/catalog-device-cookie";

export async function prepareCatalogOrder(input: unknown, buyer?: unknown) {
  const jar = await cookies();
  try {
    const result = await submitCatalogOrder(input, { buyer, token: jar.get(catalogDeviceCookie)?.value });
    if (!result.code) return { quote: result.quote };
    const settings = await getSiteSetting();
    if (result.device) {
      jar.set(catalogDeviceCookie, result.device, { ...catalogDeviceCookieOptions, maxAge: catalogDeviceSeconds });
    }
    return { quote: result.quote, code: result.code, whatsapp: settings.whatsappNumber };
  } catch (error) {
    if (error instanceof CatalogError || error instanceof CatalogBuyerError) return { error: error.message };
    console.error("Falha ao preparar pedido do catálogo.");
    return { error: "Não foi possível preparar o pedido agora. Tente novamente." };
  }
}

export async function checkCatalogCoupon(input: unknown, phone?: unknown) {
  try {
    return { coupon: await checkCouponForCustomer(input, phone) };
  } catch (error) {
    if (error instanceof CatalogError) return { error: error.message };
    console.error("Falha ao consultar cupom do catálogo.");
    return { error: "Não foi possível conferir o cupom agora. Tente novamente." };
  }
}

export async function lookupCatalogBuyer(input: unknown) {
  const token = (await cookies()).get(catalogDeviceCookie)?.value;
  return findPreviousOrders(input, token);
}

export async function forgetCatalogBuyer() {
  const jar = await cookies();
  await forgetCatalogDevice(jar.get(catalogDeviceCookie)?.value);
  jar.set(catalogDeviceCookie, "", { ...catalogDeviceCookieOptions, maxAge: 0 });
}

export async function recoverCatalogBuyer(input: unknown) {
  if (typeof input !== "string" || input.length !== 43) return false;
  const device = await redeemRecoveryLink(input);
  if (!device) return false;
  (await cookies()).set(catalogDeviceCookie, device, { ...catalogDeviceCookieOptions, maxAge: catalogDeviceSeconds });
  return true;
}
