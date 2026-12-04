import { access, readFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { normalizeRegion, uncategorized } from "../src/lib/catalog";
import { prisma } from "../src/lib/prisma";

const productSchema = z.strictObject({
  code: z.string().regex(/^INV-[0-9A-F]{16}$/),
  slug: z.string().regex(/^[a-z0-9-]+$/).max(100),
  name: z.string().min(1).max(120),
  category: z.string().trim().max(60).optional(),
  summary: z.string().max(150),
  description: z.string().max(4000),
  inventoryQuantity: z.number().int().min(0).max(1_000_000),
  price: z.number().int().positive().max(2_147_483_647),
  photoReference: z.url({ protocol: /^https$/ }).max(500).optional(),
  imageUrl: z.string().regex(/^\/generated\/estoque\/[a-z0-9-]+\.webp$/).optional(),
});

async function main() {
  const [source, mode] = process.argv.slice(2);
  if (!source || !["--check", "--apply", "--activate-existing", "--photos", "--descriptions"].includes(mode ?? "")) {
    throw new Error("Uso: import-catalog-inventory.ts <inventario.json> --check|--apply|--activate-existing|--photos|--descriptions");
  }
  if (!process.env.DATABASE_URL) throw new Error("Configure DATABASE_URL explicitamente.");
  const products = z.array(productSchema).min(1).parse(JSON.parse(await readFile(source, "utf8")));
  const codes = products.map(product => product.code);
  if (new Set(codes).size !== products.length) throw new Error("Códigos repetidos no arquivo.");
  if (new Set(products.map(product => product.slug)).size !== products.length) throw new Error("Links de produto repetidos no arquivo.");
  for (const url of new Set(products.flatMap(product => product.imageUrl ?? []))) {
    await access(join("public", url));
  }
  const matched = await prisma.catalogProduct.findMany({
    where: { code: { in: codes } },
    select: { code: true, inventoryQuantity: true },
  });
  if (matched.some(product => product.inventoryQuantity === null)) {
    throw new Error("Um código de importação coincide com um produto cadastrado manualmente.");
  }
  if (mode === "--activate-existing") {
    const activated = await prisma.$transaction(async tx => {
      const changed = await tx.$executeRaw`
        UPDATE "CatalogProduct" AS product
        SET "active" = true, "stock" = input."inventoryQuantity"
        FROM jsonb_to_recordset(${JSON.stringify(products)}::jsonb) AS input("code" text, "inventoryQuantity" integer)
        WHERE product."code" = input."code"
          AND product."inventoryQuantity" = input."inventoryQuantity"
          AND product."archivedAt" IS NULL AND NOT product."isKit" AND NOT product."active" AND product."stock" = 0
          AND NOT EXISTS (SELECT 1 FROM "CatalogOrderLine" AS line WHERE line."productId" = product."id")
      `;
      if (changed !== products.length) {
        throw new Error("O lote já foi liberado ou teve alterações. Nenhum saldo foi sobrescrito.");
      }
      return changed;
    });
    console.log(JSON.stringify({ activated }));
    return;
  }
  if (mode === "--photos") {
    if (matched.length !== products.length) throw new Error("Cadastre todos os itens antes de importar as fotos.");
    const photos = products.filter(product => product.photoReference);
    const changed = await prisma.$executeRaw`
      UPDATE "CatalogProduct" AS product
      SET "imageUrl" = CASE WHEN product."imageUrl" = '' THEN COALESCE(input."imageUrl", '') ELSE product."imageUrl" END,
          "photoReference" = CASE WHEN product."imageUrl" = '' AND input."imageUrl" IS NOT NULL THEN input."photoReference"
                                  ELSE COALESCE(product."photoReference", input."photoReference") END
      FROM jsonb_to_recordset(${JSON.stringify(photos)}::jsonb) AS input("code" text, "imageUrl" text, "photoReference" text)
      WHERE product."code" = input."code" AND product."inventoryQuantity" IS NOT NULL
        AND ((product."imageUrl" = '' AND input."imageUrl" IS NOT NULL) OR product."photoReference" IS NULL)
    `;
    console.log(JSON.stringify({ updatedPhotosOrReferences: changed }));
    return;
  }
  if (mode === "--descriptions") {
    if (matched.length !== products.length) throw new Error("Cadastre todos os itens antes de importar as descrições.");
    const changed = await prisma.$executeRaw`
      UPDATE "CatalogProduct" AS product
      SET "summary" = CASE WHEN product."summary" = '' OR product."summary" LIKE 'Unidade no inventário:%'
                           THEN input."summary" ELSE product."summary" END,
          "description" = CASE WHEN product."description" = '' OR product."description" = product."name"
                               THEN input."description" ELSE product."description" END
      FROM jsonb_to_recordset(${JSON.stringify(products)}::jsonb)
        AS input("code" text, "name" text, "summary" text, "description" text)
      WHERE product."code" = input."code" AND product."inventoryQuantity" IS NOT NULL AND product."name" = input."name"
        AND ((product."summary" IS DISTINCT FROM input."summary"
               AND (product."summary" = '' OR product."summary" LIKE 'Unidade no inventário:%'))
          OR (product."description" IS DISTINCT FROM input."description"
               AND (product."description" = '' OR product."description" = product."name")))
    `;
    console.log(JSON.stringify({ updatedDescriptions: changed }));
    return;
  }
  const existing = new Set(matched.map(product => product.code));
  const newRows = products.filter(product => !existing.has(product.code));
  const inserted = mode === "--apply" ? await prisma.$transaction(async tx => {
    const rows = newRows.map(product => {
      const name = (product.category || uncategorized).replace(/\s+/g, " ");
      return { ...product, category: normalizeRegion(name) === "a classificar" ? uncategorized : name };
    });
    const categories = new Map(rows.map(({ category }) => [normalizeRegion(category), category]));
    for (const [key, name] of categories) {
      const saved = await tx.catalogCategory.upsert({ where: { key }, create: { key, name }, update: {} });
      categories.set(key, saved.name);
    }
    const result = rows.length ? await tx.catalogProduct.createMany({
      data: rows.map(product => ({
        ...product, category: categories.get(normalizeRegion(product.category)),
        imageUrl: product.imageUrl ?? "", stock: product.inventoryQuantity, active: true,
      })),
      skipDuplicates: true,
    }) : { count: 0 };
    const persisted = await tx.catalogProduct.count({
      where: { code: { in: codes }, inventoryQuantity: { not: null } },
    });
    if (persisted !== products.length) throw new Error("Há itens sem cadastro. Verifique conflitos de código ou link.");
    return result.count;
  }) : 0;
  console.log(JSON.stringify({
    imported: inserted, alreadyRegistered: matched.length, validated: products.length,
    photoReferences: products.filter(product => product.photoReference).length,
    photos: products.filter(product => product.imageUrl).length,
  }));
}

main()
  .catch(error => { console.error(error); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
