
import { hash } from "bcryptjs";
import { prisma } from "../src/lib/prisma";
import { deliveryKey, normalizeRegion } from "../src/lib/catalog";

async function main() {
  const database = new URL(process.env.DATABASE_URL ?? "");
  if (database.hostname !== "127.0.0.1" || database.pathname !== "/catalog_preview") {
    throw new Error("Use um banco local separado com o nome catalog_preview.");
  }
  const password = process.env.CATALOG_PREVIEW_PASSWORD;
  if (!password) throw new Error("Defina CATALOG_PREVIEW_PASSWORD para a conta de teste.");

  const settings = {
    enabled: true, pixEnabled: true, debitEnabled: true, cardEnabled: true, installmentsEnabled: true, maxInstallments: 6, minimumInstallment: 5000, pixRate: 500, cardRate: 200,
    pickupLeadTime: "Até 1 hora após a confirmação",
    deliveryLeadTime: "Até 1 dia útil após a confirmação",
  };
  await prisma.catalogSetting.upsert({ where: { id: "main" }, create: settings, update: settings });

  const passwordHash = await hash(password, 12);
  for (const account of [
    { email: "catalogo@preview.local", name: "Operação do catálogo", role: "catalog" },
    { email: "editor@preview.local", name: "Editor da landing", role: "editor" },
  ]) {
    await prisma.adminUser.upsert({ where: { email: account.email }, create: { ...account, passwordHash, teamMember: { create: { name: account.name } } }, update: { passwordHash } });
  }

  const products = [
    { code: "CERA500", slug: "cera-spray-500-ml", name: "Cera Spray 500 ml", category: "Cuidados automotivos",
      summary: "Brilho e acabamento para a pintura.", description: "Cera em spray para finalizar a limpeza do veículo. Aplique sobre a superfície limpa e seque com um pano de microfibra. Produto ilustrativo da prévia.",
      imageUrl: "/generated/carousel-auto-care.png", price: 3000, stock: 12, featured: true, promotionPrice: 2500, pixDiscount: true, stackDiscount: true },
    { code: "MULTI500", slug: "limpador-multiuso-500-ml", name: "Limpador Multiuso 500 ml", category: "Cuidados para casa",
      summary: "Limpeza cotidiana de superfícies laváveis.", description: "Limpador multiuso para bancadas e outras superfícies laváveis. Teste em uma área pequena antes de usar. Produto ilustrativo da prévia.",
      imageUrl: "/generated/carousel-home-care.png", price: 1990, stock: 8, featured: false, promotionPrice: 1690, cardDiscount: true, pixDiscount: true },
    { code: "PANO40", slug: "pano-de-microfibra-40-cm", name: "Pano de Microfibra 40 cm", category: "Acessórios",
      summary: "Pano macio para aplicar e remover produtos.", description: "Pano de microfibra reutilizável para aplicação e remoção de produtos em carro ou casa. Produto ilustrativo da prévia.",
      imageUrl: "/generated/hero-care-studio.png", price: 1500, stock: 10, featured: false, cardDiscount: true, pixDiscount: true },
  ];
  const kit = {
    code: "KITBRILHO", slug: "kit-acabamento", name: "Kit Acabamento", category: "Kits",
    summary: "Cera spray e pano de microfibra para finalizar a limpeza.", description: "Kit com uma Cera Spray 500 ml e um Pano de Microfibra 40 cm. Kit ilustrativo da prévia.",
    imageUrl: "/generated/carousel-auto-care.png", price: 3900, active: true, featured: true, isKit: true, pixDiscount: true,
  };
  const categories = new Map<string, string>();
  for (const { category } of [...products, kit]) {
    const key = normalizeRegion(category);
    const saved = await prisma.catalogCategory.upsert({ where: { key }, update: {}, create: { key, name: category } });
    categories.set(category, saved.name);
  }
  const rows = [];
  for (const data of products) {
    rows.push(await prisma.catalogProduct.upsert({
      where: { code: data.code }, update: {}, create: { ...data, category: categories.get(data.category), active: true },
    }));
  }
  await prisma.catalogProduct.upsert({
    where: { code: kit.code }, update: {},
    create: { ...kit, category: categories.get(kit.category), components: { create: [{ productId: rows[0].id, quantity: 1 }, { productId: rows[2].id, quantity: 1 }] } },
  });

  for (const data of [{ city: "Maceió", district: "Poço", fee: 800 }, { city: "Maceió", district: "Ponta Verde", fee: 1200 }]) {
    const region = { ...data, state: "AL" };
    const key = deliveryKey(region);
    await prisma.catalogDeliveryZone.upsert({ where: { key }, update: {}, create: { key, ...region } });
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
