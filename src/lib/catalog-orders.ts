
import { createHash, createHmac, randomBytes } from "node:crypto";
import { z } from "zod";
import { prepareOrderBuyer } from "@/lib/catalog-customers";
import { buyerSchema } from "@/lib/catalog-buyers";
import { couponMinimumMessage, couponSavings, couponValidity, isCouponCode, maxCouponCodeLength, normalizeCouponCode, type Coupon } from "@/lib/catalog-coupons";
import { prisma } from "@/lib/prisma";
import { lockProductBalance, onlineAvailable, physicalAvailable } from "@/lib/store-stock";
import { catalogSettings, productInclude, publicProduct } from "@/lib/catalog-data";
import {
  availableCreditInstallments, brazilStates, catalogPayments, deliveryKey, estimatedLeadTime, maxCardInstallments, maxCartLines, maxOrderCents, maxQuantity, merchandiseTotal, money, nextOrderProgress, paymentOptions,
  stockRequirements, unitAmounts, type OrderProgress, type Quote,
} from "@/lib/catalog";

const checkoutSchema = z.object({
  items: z.array(z.object({ id: z.string().min(1).max(64), quantity: z.number().int().min(1).max(maxQuantity) })).min(1).max(maxCartLines),
  payment: z.enum(catalogPayments).nullable(),
  installments: z.number().int().min(2).max(maxCardInstallments).nullable().optional(),
  fulfillment: z.enum(["PICKUP", "DELIVERY"]),
  region: z.object({ city: z.string().trim().min(1).max(60), district: z.string().trim().min(1).max(60), state: z.enum(brazilStates) }).nullable(),
  couponCode: z.string().trim().max(maxCouponCodeLength).optional(),
  acceptedKey: z.string().length(64).optional(),
  requestId: z.uuid().optional(),
});

type CheckoutInput = z.infer<typeof checkoutSchema>;

const componentsSchema = z.array(z.object({ id: z.string(), name: z.string(), quantity: z.number().int().positive() }));

export class CatalogError extends Error {}

export async function findActiveCatalogCoupon(input: unknown, now = new Date()): Promise<Coupon> {
  const code = typeof input === "string" ? normalizeCouponCode(input) : "";
  if (!isCouponCode(code)) throw new CatalogError("Informe um código de cupom válido.");
  const coupon = await prisma.catalogCoupon.findUnique({ where: { code, active: true } });
  if (!coupon) throw new CatalogError("Cupom inválido ou inativo. Confira o código ou remova o cupom.");
  const validity = couponValidity(coupon, now);
  if (validity === "expired") throw new CatalogError("Este cupom venceu.");
  if (validity === "scheduled") throw new CatalogError("Este cupom ainda não está no período de validade.");
  const { kind, amount, minimumAmount, oncePerCustomer } = coupon;
  return { code, kind, amount, minimumAmount, oncePerCustomer };
}

const buyerContact = buyerSchema.pick({ phone: true });

async function hasUsedCoupon(code: string, phone: string, customerKey: string) {
  return Boolean(await prisma.catalogOrder.findFirst({
    where: {
      couponCode: code, status: { not: "CANCELED" },
      OR: [{ couponCustomerKey: customerKey }, { repeatCustomer: { phone } }],
    },
    select: { id: true },
  }));
}

async function getCouponIdentity(coupon: Coupon | null, rawPhone: unknown) {
  if (!coupon) return null;
  const phone = buyerSchema.shape.phone.safeParse(rawPhone);
  if (!phone.success) {
    if (coupon.oncePerCustomer) throw new CatalogError("Informe seu telefone com DDD para aplicar este cupom.");
    return null;
  }
  const secret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET não configurado para o controle de cupons.");
  const key = createHmac("sha256", secret).update("catalog-coupon:" + coupon.code + ":" + phone.data).digest("hex");
  if (coupon.oncePerCustomer && await hasUsedCoupon(coupon.code, phone.data, key)) {
    throw new CatalogError("Este cupom já foi usado com o telefone informado.");
  }
  return { phone: phone.data, key };
}

export async function checkCouponForCustomer(code: unknown, phone: unknown) {
  const coupon = await findActiveCatalogCoupon(code);
  if (coupon.oncePerCustomer) await getCouponIdentity(coupon, phone);
  return coupon;
}

function parseCheckout(raw: unknown) {
  const parsed = checkoutSchema.safeParse(raw);
  if (!parsed.success) throw new CatalogError("Revise os itens e as opções do carrinho.");
  return parsed.data;
}

export async function quoteCatalog(raw: unknown, phone?: unknown) {
  return priceCheckout(parseCheckout(raw), phone);
}

async function priceCheckout(input: CheckoutInput, phone?: unknown) {
  const items = [...input.items].sort((a, b) => a.id.localeCompare(b.id));
  if (new Set(items.map(item => item.id)).size !== items.length) {
    throw new CatalogError("Revise as quantidades do carrinho.");
  }
  const region = input.fulfillment === "DELIVERY" ? input.region : null;
  if (input.fulfillment === "DELIVERY" && !region) {
    throw new CatalogError("Preencha cidade, estado e bairro para a entrega.");
  }
  const now = new Date();
  const [settings, products, zone, coupon] = await Promise.all([
    catalogSettings(),
    prisma.catalogProduct.findMany({ where: { active: true, archivedAt: null, id: { in: items.map(item => item.id) } }, include: productInclude }),
    region ? prisma.catalogDeliveryZone.findUnique({ where: { key: deliveryKey(region) } }) : null,
    input.couponCode ? findActiveCatalogCoupon(input.couponCode, now) : null,
  ]);
  if (!settings.enabled) throw new CatalogError("O catálogo está indisponível no momento.");
  const options = paymentOptions(settings);
  const paymentAvailable = input.payment !== null && (options.includes(input.payment) || (input.payment === "CARD" && settings.cardEnabled));
  if (options.length ? !paymentAvailable : input.payment !== null) {
    throw new CatalogError("As opções de pagamento mudaram. Atualize o catálogo e revise o carrinho.");
  }
  const installments = input.installments ?? null;
  if (input.payment === "CARD_INSTALLMENTS" ? !installments || installments > settings.maxInstallments : installments !== null) {
    throw new CatalogError("Confira a quantidade de parcelas disponível para o pagamento.");
  }
  const productMap = new Map(products.map(product => [product.id, product]));
  const lines = items.map(({ id, quantity }) => {
    const product = productMap.get(id);
    if (!product) throw new CatalogError("Um item foi retirado do catálogo. Atualize o carrinho.");
    const visible = publicProduct(product, now);
    if (visible.stock < quantity) throw new CatalogError("Quantidade indisponível para " + product.name + ".");
    return {
      productId: id, name: product.name, code: product.code, quantity, unitPrice: product.price,
      ...unitAmounts(visible, settings, input.payment),
      components: product.isKit
        ? product.components.map(part => ({ id: part.productId, name: part.product.name, quantity: part.quantity })).sort((a, b) => a.id.localeCompare(b.id))
        : [{ id, name: product.name, quantity: 1 }],
    };
  });
  const needs = stockRequirements(lines);
  const stock = new Map(products.flatMap(product => [[product.id, onlineAvailable(product)] as const, ...product.components.map(part => [part.productId, onlineAvailable(part.product)] as const)]));
  for (const part of needs) {
    if ((stock.get(part.id) ?? 0) < part.quantity) {
      throw new CatalogError("A quantidade de " + part.name + " no carrinho e nos kits supera o estoque.");
    }
  }
  const subtotal = lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);
  const promotion = lines.reduce((sum, line) => sum + line.promotion * line.quantity, 0);
  const discount = lines.reduce((sum, line) => sum + line.discount * line.quantity, 0);
  if (subtotal > maxOrderCents) throw new CatalogError("O valor do carrinho excede o limite por pedido.");
  const merchandise = merchandiseTotal({ subtotal, promotion, discount });
  if (coupon && merchandise < coupon.minimumAmount) throw new CatalogError(couponMinimumMessage(coupon.minimumAmount));
  const couponIdentity = await getCouponIdentity(coupon, phone);
  const couponDiscount = couponSavings(coupon, merchandise);
  const fee = input.fulfillment === "PICKUP" ? 0 : zone?.fee ?? null;
  const total = fee === null ? null : merchandise - couponDiscount + fee;
  const minimumInstallment = installments ? settings.minimumInstallment : null;
  if (installments && installments > availableCreditInstallments(merchandise - couponDiscount + (fee ?? 0), settings)) {
    throw new CatalogError("O total disponível não permite essa quantidade de parcelas. O mínimo por parcela é " + money(settings.minimumInstallment) + ".");
  }
  if (total !== null && total > maxOrderCents) {
    throw new CatalogError("O valor do carrinho excede o limite por pedido.");
  }
  const details = {
    lines, subtotal, promotion, discount, fee, total, payment: input.payment, installments,
    fulfillment: input.fulfillment,
    leadTime: estimatedLeadTime(settings, input.fulfillment, fee),
    region: region ? (zone ?? region).district + " — " + (zone ?? region).city + "/" + region.state : null,
    ...(coupon ? { couponCode: coupon.code, couponDiscount } : {}),
    ...(minimumInstallment !== null ? { minimumInstallment } : {}),
  };
  const key = createHash("sha256").update(JSON.stringify(details)).digest("hex");
  const quote: Quote = { ...details, couponCode: coupon?.code ?? null, couponDiscount, minimumInstallment, lines: lines.map(line => ({
      productId: line.productId, name: line.name, code: line.code, quantity: line.quantity,
      unitPrice: line.unitPrice, promotion: line.promotion, discount: line.discount,
    })), key };
  return { input, details, quote, couponIdentity, couponSingleUse: coupon?.oncePerCustomer ?? false };
}

export async function submitCatalogOrder(raw: unknown, context?: { buyer: unknown; token?: string }) {
  const input = parseCheckout(raw);
  if (input.requestId && input.acceptedKey) {
    const existing = await prisma.catalogOrder.findUnique({
      where: { requestId: input.requestId },
      select: {
        code: true, quoteKey: true, subtotal: true, promotion: true, discount: true, couponCode: true,
        couponDiscount: true, fee: true, total: true, payment: true, installments: true, minimumInstallment: true,
        fulfillment: true, leadTime: true, region: true,
        lines: { select: { productId: true, name: true, code: true, quantity: true, unitPrice: true, promotion: true, discount: true } },
      },
    });
    if (existing) {
      const { code, quoteKey: key, ...quote } = existing;
      if (key !== input.acceptedKey) throw new CatalogError("Revise o carrinho para iniciar um novo pedido.");
      return { quote: { ...quote, key }, code };
    }
  }

  const contact = buyerContact.safeParse(context?.buyer);
  const { details, quote, couponIdentity, couponSingleUse } = await priceCheckout(input, contact.data?.phone);
  if (!input.requestId || input.acceptedKey !== quote.key) return { quote };
  const { lines, ...amounts } = details;
  const buyer = context ? await prepareOrderBuyer(context.buyer, input.fulfillment === "DELIVERY" ? input.region : null, context.token) : null;
  let device = buyer?.token;
  const order = await prisma.catalogOrder.create({
    data: {
      ...amounts,
      ...buyer?.data,
      couponCustomerKey: couponIdentity?.key,
      couponSingleUse,
      code: "CC-" + randomBytes(8).toString("hex").toUpperCase(),
      requestId: input.requestId,
      quoteKey: quote.key,
      lines: { create: lines },
    },
  }).catch(async (error: unknown) => {
    const retried = await prisma.catalogOrder.findUnique({ where: { requestId: input.requestId } });
    if (retried) { device = undefined; return retried; }
    if (couponSingleUse && quote.couponCode && couponIdentity
        && await hasUsedCoupon(quote.couponCode, couponIdentity.phone, couponIdentity.key)) {
      throw new CatalogError("Este cupom já foi usado com o telefone informado.");
    }
    throw error;
  });
  if (order.quoteKey !== quote.key) throw new CatalogError("Revise o carrinho para iniciar um novo pedido.");
  return { quote, code: order.code, device };
}

export async function confirmCatalogOrder(id: string, agreedFee: number | null, agreedLeadTime?: string, operator?: string) {
  return prisma.$transaction(async tx => {
    const order = await tx.catalogOrder.findUnique({ where: { id }, include: { lines: true } });
    if (!order || order.status === "CANCELED") throw new CatalogError("Pedido indisponível para confirmação.");
    if (order.status === "CONFIRMED") return;
    const fee = order.fee ?? agreedFee;
    if (fee === null || !Number.isInteger(fee) || fee < 0) throw new CatalogError("Informe o frete combinado.");
    const leadTime = (order.fee !== null ? order.leadTime : null) ?? agreedLeadTime?.trim();
    if (!leadTime || leadTime.length > 120) throw new CatalogError("Informe o prazo combinado com o cliente.");
    const total = merchandiseTotal(order) + fee;
    if (total > maxOrderCents) throw new CatalogError("O valor excede o limite por pedido.");
    if (order.installments && order.minimumInstallment && Math.floor(total / order.installments) < order.minimumInstallment) {
      throw new CatalogError("O total confirmado fica abaixo do mínimo de " + money(order.minimumInstallment) + " por parcela.");
    }
    const changed = await tx.catalogOrder.updateMany({
      where: { id, status: "PENDING" },
      data: { status: "CONFIRMED", fee, total, leadTime, confirmedAt: new Date() },
    });
    if (!changed.count) {
      const current = await tx.catalogOrder.findUnique({ where: { id }, select: { status: true } });
      if (current?.status === "CONFIRMED") return;
      throw new CatalogError("O pedido mudou. Confira o estado e tente novamente.");
    }
    const needs = stockRequirements(order.lines.map(line => ({
      quantity: line.quantity, components: componentsSchema.parse(line.components),
    })));
    for (const component of needs) {
      const balance = await lockProductBalance(tx, component.id);
      const available = balance && physicalAvailable(balance);
      if (typeof available === "number" && available < component.quantity) {
        throw new CatalogError("Saldo insuficiente para " + component.name + ".");
      }
      const [stock] = await tx.catalogProduct.updateManyAndReturn({
        where: {
          id: component.id, stock: { gte: component.quantity }, active: true, archivedAt: null, isKit: false,
          OR: [{ physicalStock: null }, { physicalStock: { gte: component.quantity } }],
        },
        data: { stock: { decrement: component.quantity }, physicalStock: { decrement: component.quantity } },
        select: { physicalStock: true },
      });
      if (!stock) throw new CatalogError("Saldo insuficiente para " + component.name + ".");
      if (stock.physicalStock !== null) {
        await tx.storeStockMovement.create({ data: {
          kind: "ONLINE_SALE", productId: component.id, difference: -component.quantity,
          balance: stock.physicalStock, reference: order.code, onlineOrderId: id, operator,
        } });
      }
    }
  });
}

export async function cancelCatalogOrder(id: string, restock: boolean, operator?: string) {
  return prisma.$transaction(async tx => {
    const order = await tx.catalogOrder.findUnique({ where: { id }, include: { lines: true } });
    if (!order || order.status === "CANCELED") return;
    const changed = await tx.catalogOrder.updateMany({
      where: { id, status: order.status }, data: { status: "CANCELED" },
    });
    if (!changed.count) throw new CatalogError("O pedido mudou. Confira o estado e tente novamente.");
    if (restock && order.status === "CONFIRMED") {
      const needs = stockRequirements(order.lines.map(line => ({
        quantity: line.quantity, components: componentsSchema.parse(line.components),
      })));
      const physicalMovements = await tx.storeStockMovement.findMany({
        where: { onlineOrderId: id, kind: "ONLINE_SALE" }, select: { productId: true, difference: true },
      });
      const physicalReturns = new Map(physicalMovements.map(movement => [movement.productId, -movement.difference]));
      for (const component of needs) {
        const physicalQuantity = physicalReturns.get(component.id);
        const stock = await tx.catalogProduct.update({
          where: { id: component.id }, select: { physicalStock: true },
          data: {
            stock: { increment: component.quantity },
            ...(physicalQuantity ? { physicalStock: { increment: physicalQuantity } } : {}),
          },
        });
        if (physicalQuantity && stock.physicalStock !== null) {
          await tx.storeStockMovement.create({ data: {
            kind: "ONLINE_RETURN", productId: component.id, difference: physicalQuantity,
            balance: stock.physicalStock, reference: order.code, onlineOrderId: id, operator,
          } });
        }
      }
    }
  });
}

export async function advanceCatalogOrder(id: string, progress: OrderProgress) {
  const order = await prisma.catalogOrder.findUnique({
    where: { id }, select: { fulfillment: true, status: true, progress: true },
  });
  if (!order || order.status !== "CONFIRMED") throw new CatalogError("Confirme o pedido antes de atualizar a separação.");
  if (order.progress !== progress) throw new CatalogError("O pedido já mudou de etapa. Confira a fila.");
  const next = nextOrderProgress(order.fulfillment, progress);
  if (!next) throw new CatalogError("Este pedido já foi concluído.");
  const changed = await prisma.catalogOrder.updateMany({
    where: { id, status: "CONFIRMED", progress },
    data: { progress: next },
  });
  if (!changed.count) throw new CatalogError("O pedido já mudou de etapa. Confira a fila.");
}

export async function recordCatalogPayment(id: string, received: boolean) {
  const changed = await prisma.catalogOrder.updateMany({
    where: { id, status: "CONFIRMED", paidAt: received ? null : { not: null } },
    data: { paidAt: received ? new Date() : null },
  });
  if (changed.count) return;
  const order = await prisma.catalogOrder.findUnique({
    where: { id }, select: { status: true, paidAt: true },
  });
  if (!order || order.status !== "CONFIRMED") throw new CatalogError("Confirme o pedido antes de registrar o pagamento.");
  if (Boolean(order.paidAt) !== received) throw new CatalogError("O pagamento mudou. Confira a situação do pedido.");
}
