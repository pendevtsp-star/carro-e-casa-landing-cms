
"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireCapability } from "@/lib/admin-auth";
import { saveImageFromForm } from "@/lib/admin-media";
import { brazilStates, deliveryKey, maxCardInstallments, normalizeRegion, isOrderProgress, uncategorized } from "@/lib/catalog";
import { parseCents, parseCatalogDate, parsePromotion } from "@/lib/catalog-admin-input";
import { removeCatalogCategory, writeCatalogCategory } from "@/lib/catalog-categories";
import { isCouponCode, normalizeCouponCode } from "@/lib/catalog-coupons";
import { maxCatalogPhotos, maxCatalogUploadMb } from "@/lib/catalog-photo-limits";
import { removeCatalogPhotos } from "@/lib/catalog-photo-removal";
import { advanceCatalogOrder, cancelCatalogOrder, CatalogError, confirmCatalogOrder, recordCatalogPayment } from "@/lib/catalog-orders";
import { promotionRemovals, promotionStatus } from "@/lib/catalog-promotions";
import { createRecoveryLink } from "@/lib/catalog-customers";
import { prisma } from "@/lib/prisma";
import { formBool, formString } from "@/lib/utils";

const catalog = "/admin/catalogo";
const orders = "/admin/pedidos";
const promotions = catalog + "/promocoes";
const coupons = catalog + "/cupons";
const categories = catalog + "/categorias";
const discountRules = catalog + "/regras";
const idSchema = z.string().regex(/^[a-z0-9-]{1,64}$/i);
const textField = (max: number) => z.string().trim().min(1, "Preencha os campos obrigatórios.").max(max);
const stockSchema = z.string().regex(/^\d{1,7}$/, "Informe um saldo inteiro.").transform(Number).pipe(z.number().max(1_000_000));
const quickEditSchema = z.discriminatedUnion("field", [
  z.object({ field: z.literal("stock"), expected: z.number().int().min(0).max(1_000_000), value: stockSchema }),
  z.object({ field: z.literal("active"), expected: z.boolean() }),
]);
const codeSchema = z.string().regex(/^[A-Z0-9][A-Z0-9_-]{0,39}$/, "Use letras, números, traço ou sublinhado no código.");
const imageSchema = z.string().regex(/^\/(?:brand|generated|media)\/[a-z0-9_/-]+\.(?:png|jpe?g|webp|avif)$/i, "Selecione uma imagem da biblioteca ou envie uma foto.").or(z.literal(""));

async function save(path: string, change: (operator: string) => Promise<unknown>, permissions: "manageCatalog" | "manageOrders" = "manageCatalog") {
  const operator = await requireCapability(permissions);
  const separator = path.includes("?") ? "&" : "?";
  try {
    await change(operator.name);
  } catch (error) {
    if (error instanceof z.ZodError || error instanceof CatalogError) {
      const message = error instanceof z.ZodError ? error.issues[0].message : error.message;
      redirect(path + separator + "erro=" + encodeURIComponent(message));
    }
    console.error("Falha em operação do catálogo.", error);
    redirect(path + separator + "erro=" + encodeURIComponent("Não foi possível salvar. Confira os dados e tente novamente."));
  }
  revalidatePath("/loja", "layout");
  revalidatePath(catalog, "layout");
  revalidatePath(orders);
  revalidatePath("/admin/operacao/estoque");
  revalidatePath("/");
  redirect(path + separator + "saved=1");
}

export async function saveCatalogProduct(form: FormData) {
  const id = idSchema.safeParse(formString(form, "id")).data;
  await save(id ? catalog + "/" + id : catalog + "/novo", async () => {
    const code = codeSchema.parse(formString(form, "code").toUpperCase());
    const name = textField(120).parse(formString(form, "name"));
    const category = formString(form, "category") || uncategorized;
    if (!await prisma.catalogCategory.findUnique({ where: { name: category } })) {
      throw new CatalogError("Selecione uma categoria disponível ou use Sem categoria.");
    }
    const summary = z.string().trim().max(150).parse(formString(form, "summary"));
    const description = z.string().trim().max(4000).parse(formString(form, "description"));
    const barcode = formString(form, "barcode") ? z.string().regex(/^\d{4,30}$/, "Use somente números no código de barras.").parse(formString(form, "barcode")) : null;
    const inventoryUnit = z.string().trim().max(12).parse(formString(form, "inventoryUnit")).toUpperCase() || "UN";
    if (barcode && await prisma.catalogProduct.findFirst({ where: { barcode, ...(id ? { id: { not: id } } : {}) }, select: { id: true } })) {
      throw new CatalogError("Este código de barras já está em uso.");
    }
    const price = parseCents(formString(form, "price"), "o preço");
    if (!price) throw new CatalogError("O preço precisa ser maior que zero.");
    const promotion = parsePromotion(form, price);

    const existing = id ? await prisma.catalogProduct.findUniqueOrThrow({ where: { id, archivedAt: null } }) : null;
    const isKit = existing?.isKit ?? (formString(form, "kind") === "kit");
    const stock = isKit ? 0 : stockSchema.parse(formString(form, "stock"));
    const componentIds = form.getAll("componentId");
    const quantities = form.getAll("componentQuantity");
    const components = isKit ? componentIds.filter(Boolean).map(id => {
      const index = componentIds.indexOf(id);
      return { productId: idSchema.parse(id), quantity: z.coerce.number().int().min(1).max(99).parse(quantities[index]) };
    }) : [];
    if (isKit && (components.length < 1 || components.length > 20 || new Set(components.map(part => part.productId)).size !== components.length)) {
      throw new CatalogError("Selecione até 20 componentes diferentes para o kit.");
    }
    if (isKit) {
      const count = await prisma.catalogProduct.count({ where: { id: { in: components.map(part => part.productId) }, isKit: false, archivedAt: null } });
      if (count !== components.length) throw new CatalogError("Selecione produtos avulsos para compor o kit.");
    }

    const otherProduct = await prisma.catalogProduct.findUnique({ where: { code }, select: { id: true } });
    if (otherProduct && otherProduct.id !== id) throw new CatalogError("Já existe um produto ou kit com esse código.");
    const expectedPhotos = form.get("expectedPhotos");
    if (existing && expectedPhotos !== null && expectedPhotos !== JSON.stringify([existing.imageUrl, ...existing.galleryImageUrls])) {
      throw new CatalogError("As fotos mudaram. Confira a galeria atual antes de salvar.");
    }
    const cover = imageSchema.parse(formString(form, "imageUrl") || existing?.imageUrl || "");
    const coverFile = form.get("file");
    const hasCoverUpload = coverFile instanceof File && coverFile.size > 0;
    const galleryFiles = form.getAll("galleryFiles").filter((file): file is File => file instanceof File && file.size > 0);
    const filesSize = (hasCoverUpload ? coverFile.size : 0) + galleryFiles.reduce((bytes, file) => bytes + file.size, 0);
    if (filesSize > maxCatalogUploadMb * 1024 * 1024) {
      throw new CatalogError("Envie até " + maxCatalogUploadMb + " MB de fotos por vez.");
    }

    const gallery = new Set(existing?.galleryImageUrls);
    const libraryPhoto = imageSchema.parse(formString(form, "galleryLibrary"));
    if (libraryPhoto) gallery.add(libraryPhoto);
    if (!hasCoverUpload && cover) gallery.delete(cover);
    if (gallery.size + galleryFiles.length + Number(hasCoverUpload || Boolean(cover)) > maxCatalogPhotos) {
      throw new CatalogError("Cada item pode ter até " + maxCatalogPhotos + " fotos, incluindo a capa.");
    }

    const imageUpload = await saveImageFromForm(coverFile, name);
    for (const file of galleryFiles) {
      const uploaded = await saveImageFromForm(file, name);
      if (uploaded) gallery.add(uploaded);
    }
    const [imageUrl = "", ...galleryImageUrls] = [imageUpload ?? cover, ...gallery].filter(Boolean);
    const data = {
      code, name, category, summary, description, imageUrl, galleryImageUrls, price, stock, isKit, barcode, inventoryUnit,
      ...promotion,
      active: formBool(form, "active"), featured: formBool(form, "featured"),
      pixDiscount: formBool(form, "pixDiscount"), cardDiscount: formBool(form, "cardDiscount"), stackDiscount: formBool(form, "stackDiscount"),
    };
    if (!existing) {
      const slugBase = normalizeRegion(name).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
      const slug = (slugBase || "produto") + "-" + code.toLowerCase();
      return prisma.catalogProduct.create({ data: { ...data, slug, components: { create: components } } });
    }
    const expectedStock = stockSchema.parse(formString(form, "expectedStock"));
    const expectedActive = z.enum(["true", "false"]).parse(formString(form, "expectedActive")) === "true";
    const expectedCategory = formString(form, "expectedCategory");
    return prisma.$transaction(async tx => {
      const updated = await tx.catalogProduct.updateMany({
        where: { id: existing.id, archivedAt: null, stock: expectedStock, active: expectedActive, category: expectedCategory,
          imageUrl: existing.imageUrl, galleryImageUrls: { equals: existing.galleryImageUrls } },
        data,
      });
      if (!updated.count) throw new CatalogError("O item foi atualizado. Confira os dados antes de salvar.");
      if (isKit) {
        await tx.catalogKitComponent.deleteMany({ where: { kitId: existing.id } });
        await tx.catalogKitComponent.createMany({ data: components.map(part => ({ ...part, kitId: existing.id })) });
      }
    });
  });
}

export async function deleteCatalogPhotos(input: unknown): Promise<string | null> {
  await requireCapability("manageCatalog");
  const photo = z.string().max(500);
  const parsed = z.object({
    id: idSchema, cover: photo, gallery: z.array(photo).max(maxCatalogPhotos),
    selected: z.array(photo.min(1)).min(1).max(maxCatalogPhotos),
  }).safeParse(input);
  if (!parsed.success) return "Selecione as fotos para excluir.";
  const { id, cover, gallery, selected } = parsed.data;
  if (!await removeCatalogPhotos(id, { cover, gallery }, selected)) {
    return "As fotos foram atualizadas. Reabra o produto e selecione novamente.";
  }
  revalidatePath(catalog + "/" + id);
  revalidatePath(catalog);
  revalidatePath("/loja", "layout");
  return null;
}

function categoryName(form: FormData) {
  return textField(60).parse(formString(form, "name").replace(/\s+/g, " "));
}

export async function saveCatalogCategory(form: FormData) {
  await save(categories, () => writeCatalogCategory(categoryName(form)));
}

export async function renameCatalogCategory(currentName: unknown, form: FormData): Promise<string | null> {
  await requireCapability("manageCatalog");
  try {
    await writeCatalogCategory(categoryName(form), z.string().min(1).parse(currentName));
  } catch (error) {
    if (error instanceof CatalogError) return error.message;
    if (error instanceof z.ZodError) return "Informe um nome de categoria de até 60 caracteres.";
    console.error("Falha ao renomear categoria.", error);
    return "Não foi possível salvar o nome. Tente novamente.";
  }
  revalidatePath(catalog, "layout");
  revalidatePath("/loja", "layout");
  return null;
}

export async function deleteCatalogCategory(input: unknown): Promise<string | null> {
  await requireCapability("manageCatalog");
  const parsed = z.object({
    name: z.string().min(1), operation: z.enum(["move", "archive"]), count: z.number().int().nonnegative(),
  }).safeParse(input);
  if (!parsed.success) return "Confira a categoria e escolha o destino dos itens.";
  const { name, operation, count } = parsed.data;
  try {
    await removeCatalogCategory(name, operation, count);
  } catch (error) {
    revalidatePath(categories);
    if (error instanceof CatalogError) return error.message;
    console.error("Falha ao excluir categoria do catálogo.", error);
    return "Não foi possível excluir a categoria. Tente novamente.";
  }
  revalidatePath(catalog, "layout");
  revalidatePath("/loja", "layout");
  if (operation === "archive") revalidatePath("/sitemap.xml");
  return null;
}

export async function saveCatalogQuickEdit(id: unknown, value: unknown): Promise<string | null> {
  await requireCapability("manageCatalog");
  const parsedId = idSchema.safeParse(id);
  const parsed = quickEditSchema.safeParse(value);
  if (!parsedId.success || !parsed.success) return "Informe um saldo inteiro entre 0 e 1.000.000.";
  const productId = parsedId.data;
  const change = parsed.data;

  try {
    const result = change.field === "stock"
      ? await prisma.catalogProduct.updateMany({
          where: { id: productId, archivedAt: null, isKit: false, stock: change.expected },
          data: { stock: change.value },
        })
      : await prisma.catalogProduct.updateMany({
          where: { id: productId, archivedAt: null, active: change.expected },
          data: { active: !change.expected },
        });
    if (!result.count) {
      revalidatePath(catalog);
      return "O item mudou. Feche a janela ou atualize a lista e tente novamente.";
    }
  } catch (error) {
    console.error("Falha na edição rápida do catálogo.", error);
    return "Não foi possível salvar. Tente novamente.";
  }

  revalidatePath(catalog);
  revalidatePath(catalog + "/[id]", "page");
  revalidatePath("/loja", "layout");
  if (change.field === "active") revalidatePath("/sitemap.xml");
  return null;
}

export async function saveAllCatalogVisibility(active: unknown): Promise<{ error: string | null; count: number }> {
  await requireCapability("manageCatalog");
  if (typeof active !== "boolean") return { error: "Ação de visibilidade inválida.", count: 0 };

  try {
    const { count } = await prisma.catalogProduct.updateMany({
      where: { active: !active, archivedAt: null },
      data: { active },
    });
    revalidatePath(catalog, "layout");
    revalidatePath("/loja", "layout");
    revalidatePath("/sitemap.xml");
    return { error: null, count };
  } catch (error) {
    console.error("Falha ao alterar a visibilidade de todo o catálogo.", error);
    return { error: "Não foi possível alterar a visibilidade. Tente novamente.", count: 0 };
  }
}

export async function saveCatalogDiscounts(form: FormData) {
  await save(catalog, async () => {
    const ids = z.array(idSchema).min(1, "Selecione ao menos um produto ou kit.").max(200).parse(form.getAll("product"));
    return prisma.catalogProduct.updateMany({
      where: { id: { in: ids }, archivedAt: null },
      data: { pixDiscount: formBool(form, "pixDiscount"), cardDiscount: formBool(form, "cardDiscount"), stackDiscount: formBool(form, "stackDiscount") },
    });
  });
}

export async function saveCatalogCoupon(form: FormData) {
  const currentCode = normalizeCouponCode(formString(form, "currentCode"));
  const editing = isCouponCode(currentCode);
  const path = editing ? coupons + "?editar=" + encodeURIComponent(currentCode) : coupons;
  await save(path, async () => {
    if (currentCode && !editing) throw new CatalogError("Cupom inválido.");
    const code = editing ? currentCode : normalizeCouponCode(formString(form, "code"));
    if (!isCouponCode(code)) throw new CatalogError("Use de 2 a 32 letras, números, traços ou sublinhados no código.");
    const kind = z.enum(["PERCENT", "FIXED"], { error: "Selecione o tipo de desconto." }).parse(formString(form, "kind"));
    const entered = formString(form, "amount");
    const amount = parseCents(kind === "PERCENT" ? entered.replace(/\s*%$/, "") : entered, "o valor do desconto");
    if (!amount || (kind === "PERCENT" && amount > 10_000)) {
      throw new CatalogError(kind === "PERCENT" ? "Informe um percentual maior que zero e de até 100%." : "Informe um valor maior que zero.");
    }

    const validFrom = parseCatalogDate(formString(form, "validFrom"), "do cupom");
    const validUntil = parseCatalogDate(formString(form, "validUntil"), "do cupom");
    if (validFrom && validUntil && validUntil <= validFrom) {
      throw new CatalogError("O fim da validade precisa ser posterior ao início.");
    }

    const minimum = formString(form, "minimumAmount");
    const minimumAmount = minimum ? parseCents(minimum, "a compra mínima") : 0;
    const data = {
      kind, amount, validFrom, validUntil, minimumAmount,
      active: formBool(form, "active"), oncePerCustomer: formBool(form, "oncePerCustomer"),
    };
    const result = editing
      ? await prisma.catalogCoupon.updateMany({ where: { code }, data })
      : await prisma.catalogCoupon.createMany({ data: { code, ...data }, skipDuplicates: true });
    if (!result.count) throw new CatalogError(editing ? "Cupom não encontrado." : "Já existe um cupom com esse código.");
  });
}

export async function saveCatalogSettings(form: FormData) {
  await save(catalog + "/configuracoes", async () => {
    const minimumInstallment = parseCents(formString(form, "minimumInstallment"), "o valor mínimo por parcela");
    if (!minimumInstallment) throw new CatalogError("O valor mínimo por parcela precisa ser maior que zero.");
    const data = {
      enabled: formBool(form, "enabled"), pixEnabled: formBool(form, "pixEnabled"),
      cardEnabled: formBool(form, "cardEnabled"),
      debitEnabled: formBool(form, "debitEnabled"),
      installmentsEnabled: formBool(form, "installmentsEnabled"),
      minimumInstallment,
      deliveryLeadTime: z.string().max(120).parse(formString(form, "deliveryLeadTime")) || null,
      pickupLeadTime: z.string().max(120).parse(formString(form, "pickupLeadTime")) || null,
      maxInstallments: z.coerce.number().int().min(2).max(maxCardInstallments).parse(formString(form, "maxInstallments")),
    };
    await prisma.catalogSetting.upsert({ where: { id: "main" }, update: data, create: { id: "main", ...data } });
    revalidatePath("/", "layout");
    revalidatePath("/sitemap.xml");
  });
}

function paymentPercent(value: string, label: string) {
  const rate = parseCents(value.replace(/\s*%$/, ""), label);
  if (rate >= 10_000) throw new CatalogError("O desconto precisa ser menor que 100%.");
  return rate;
}

function paymentPromotionStack(form: FormData) {
  const value = z.enum(["inherit", "yes", "no"], { error: "Selecione como combinar o desconto com promoções." })
    .parse(formString(form, "paymentPromotionStack"));
  return value === "inherit" ? null : value === "yes";
}

export async function saveGlobalCatalogDiscountRules(form: FormData) {
  await save(discountRules, async () => {
    const data = {
      pixRate: paymentPercent(formString(form, "pixRate"), "o percentual do Pix"),
      cardRate: paymentPercent(formString(form, "cardRate"), "o percentual do cartão à vista"),
      pixAllProducts: formBool(form, "pixAllProducts"),
      cardAllProducts: formBool(form, "cardAllProducts"),
      paymentPromotionStack: paymentPromotionStack(form),
    };
    return prisma.catalogSetting.upsert({ where: { id: "main" }, update: data, create: { id: "main", ...data } });
  });
}

export async function saveCategoryCatalogDiscountRules(form: FormData) {
  const category = formString(form, "category");
  await save(discountRules + "?categoria=" + encodeURIComponent(category), async () => {
    const pixRate = formString(form, "pixRate");
    const cardRate = formString(form, "cardRate");
    const changed = await prisma.catalogCategory.updateMany({
      where: { name: category },
      data: {
        pixRate: pixRate ? paymentPercent(pixRate, "o percentual do Pix") : null,
        cardRate: cardRate ? paymentPercent(cardRate, "o percentual do cartão à vista") : null,
        paymentPromotionStack: paymentPromotionStack(form),
      },
    });
    if (!changed.count) throw new CatalogError("Selecione uma categoria disponível.");
  });
}

export async function saveCatalogZone(form: FormData) {
  await save(catalog + "/configuracoes", async () => {
    const id = formString(form, "id");
    const city = textField(60).parse(formString(form, "city"));
    const district = textField(60).parse(formString(form, "district"));
    const state = z.enum(brazilStates).parse(formString(form, "state"));
    const key = deliveryKey({ city, district, state });
    const fee = parseCents(formString(form, "fee"), "a taxa");
    const current = await prisma.catalogDeliveryZone.findUnique({ where: { key } });
    if (current && current.id !== id) throw new CatalogError("Já existe uma taxa cadastrada para essa cidade e bairro.");
    const data = { key, city, district, state, fee };
    return id
      ? prisma.catalogDeliveryZone.update({ where: { id: idSchema.parse(id) }, data })
      : prisma.catalogDeliveryZone.create({ data });
  });
}

export async function deleteCatalogZone(form: FormData) {
  await save(catalog + "/configuracoes", async () => prisma.catalogDeliveryZone.delete({ where: { id: idSchema.parse(formString(form, "id")) } }));
}

export async function confirmOrderAction(form: FormData) {
  await save(orders, async operator => {
    const rawFee = formString(form, "fee");
    return confirmCatalogOrder(idSchema.parse(formString(form, "id")), rawFee ? parseCents(rawFee, "o frete combinado") : null, formString(form, "leadTime"), operator);
  }, "manageOrders");
}

export async function cancelOrderAction(form: FormData) {
  await save(orders, async operator => cancelCatalogOrder(idSchema.parse(formString(form, "id")), formBool(form, "restock"), operator), "manageOrders");
}

export async function registerOrderAction(form: FormData) {
  await save(orders, async () => prisma.catalogOrder.updateMany({
    where: { id: idSchema.parse(formString(form, "id")), status: "CONFIRMED" }, data: { registered: true },
  }), "manageOrders");
}

export async function prepareCustomerRecovery(id: unknown) {
  await requireCapability("manageOrders");
  const orderId = idSchema.safeParse(id);
  return orderId.success ? createRecoveryLink(orderId.data) : null;
}

export async function registerInvoiceAction(form: FormData) {
  await save(orders, async () => prisma.catalogOrder.updateMany({
    where: {
      id: idSchema.parse(formString(form, "id")), status: "CONFIRMED",
      buyerType: "COMPANY", invoiceIssuedAt: null,
    },
    data: { invoiceIssuedAt: new Date() },
  }), "manageOrders");
}

const promotionSnapshotSchema = z.object({
  price: z.number().int().positive(),
  promotionPrice: z.number().int().nullable(),
  promotionStart: z.date().nullable(),
  promotionEnd: z.date().nullable(),
  stackDiscount: z.boolean(),
});

async function writePromotion(id: string, form: FormData, expected?: z.infer<typeof promotionSnapshotSchema>) {
  const current = expected ?? await prisma.catalogProduct.findUnique({ where: { id, archivedAt: null }, select: { price: true } });
  if (!current) throw new CatalogError("Produto indisponível.");
  const data = parsePromotion(form, current.price);
  if (!data.promotionPrice) throw new CatalogError("Informe o preço promocional.");
  const changed = await prisma.catalogProduct.updateMany({
    where: { id, archivedAt: null, ...current },
    data: { ...data, stackDiscount: formBool(form, "stackDiscount") },
  });
  if (!changed.count) {
    throw new CatalogError(expected
      ? "O preço ou a promoção mudou. Atualize a lista e confira o item."
      : "O preço normal mudou. Confira o produto antes de salvar.");
  }
}

export async function savePromotionAction(form: FormData) {
  const id = idSchema.safeParse(formString(form, "id")).data;
  await save(id ? promotions + "?editar=" + id : promotions, async () => {
    if (!id) throw new CatalogError("Selecione um produto ou kit.");
    await writePromotion(id, form);
  });
}

export async function saveCatalogPromotionDialogAction(form: FormData, snapshot: unknown): Promise<string | null> {
  await requireCapability("manageCatalog");
  const id = idSchema.safeParse(formString(form, "id")).data;
  const expected = promotionSnapshotSchema.safeParse(snapshot);
  if (!id || !expected.success) return "Atualize a lista e selecione o produto novamente.";
  try {
    await writePromotion(id, form, expected.data);
  } catch (error) {
    if (error instanceof CatalogError) return error.message;
    console.error("Falha ao salvar promoção.", error);
    return "Não foi possível salvar. Confira os dados e tente novamente.";
  }
  revalidatePromotionPages();
  return null;
}

function revalidatePromotionPages() {
  revalidatePath(catalog, "layout");
  revalidatePath("/loja", "layout");
}

export async function removeCatalogPromotionAction(id: unknown, operation: unknown, snapshot: unknown): Promise<string | null> {
  await requireCapability("manageCatalog");
  const productId = idSchema.safeParse(id).data;
  const kind = z.enum(promotionRemovals).safeParse(operation).data;
  const expected = promotionSnapshotSchema.safeParse(snapshot).data;
  if (!productId || !kind || !expected) return "Atualize a lista e selecione o produto novamente.";

  const now = new Date();
  const status = promotionStatus(expected, now);
  if (status === "none" || (kind === "end" && status !== "active") || (kind === "cancel" && status !== "scheduled")) {
    return "A situação da promoção mudou. Atualize a lista e confira o item.";
  }

  try {
    const changed = await prisma.catalogProduct.updateMany({
      where: { id: productId, archivedAt: null, ...expected },
      data: kind === "end" ? { promotionEnd: now } : { promotionPrice: null, promotionStart: null, promotionEnd: null },
    });
    if (!changed.count) return "A configuração da promoção mudou. Atualize a lista e confira o item.";
  } catch (error) {
    console.error("Falha ao remover promoção.", error);
    return "Não foi possível concluir a ação. Tente novamente.";
  }

  revalidatePromotionPages();
  return null;
}

export async function saveMonthlyHighlightsAction(form: FormData) {
  await save(promotions, async () => {
    const monthlyHighlights = formBool(form, "monthlyHighlights");
    await prisma.catalogSetting.upsert({
      where: { id: "main" }, create: { monthlyHighlights }, update: { monthlyHighlights },
    });
  });
}

export async function advanceOrderAction(form: FormData) {
  const progress = formString(form, "progress");
  const requestedFilter = formString(form, "filter");
  const code = formString(form, "code");
  const query = new URLSearchParams();
  if (isOrderProgress(requestedFilter)) query.set("estado", requestedFilter);
  if (code) query.set("busca", code.slice(0, 30));
  await save(query.size ? orders + "?" + query : orders, async () => {
    if (!isOrderProgress(progress)) throw new CatalogError("Etapa do pedido inválida.");
    return advanceCatalogOrder(idSchema.parse(formString(form, "id")), progress);
  }, "manageOrders");
}

export async function recordPaymentAction(form: FormData) {
  const code = formString(form, "code");
  const stage = formString(form, "filter");
  const query = new URLSearchParams();
  if (isOrderProgress(stage)) query.set("estado", stage);
  if (code) query.set("busca", code.slice(0, 30));
  await save(query.size ? orders + "?" + query : orders, async () => {
    const received = z.enum(["received", "pending"]).parse(formString(form, "paymentStatus"));
    return recordCatalogPayment(idSchema.parse(formString(form, "id")), received === "received");
  }, "manageOrders");
}
