BEGIN;

CREATE TABLE "CatalogCategory" (
    "name" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    CONSTRAINT "CatalogCategory_pkey" PRIMARY KEY ("name")
);

CREATE UNIQUE INDEX "CatalogCategory_key_key" ON "CatalogCategory"("key");

INSERT INTO "CatalogCategory" ("name", "key") VALUES ('Sem categoria', 'sem categoria');

CREATE TEMP TABLE catalog_category_names ON COMMIT DROP AS
SELECT DISTINCT "category" AS original,
    btrim(regexp_replace("category", '[[:space:]]+', ' ', 'g')) AS label,
    btrim(regexp_replace(
        lower(regexp_replace(normalize("category", NFD), U&'[\0300-\036F]', '', 'g')),
        '[[:space:]]+', ' ', 'g'
    )) AS key
FROM "CatalogProduct";

INSERT INTO "CatalogCategory" ("name", "key")
SELECT min(label), key
FROM catalog_category_names
WHERE key NOT IN ('', 'sem categoria', 'a classificar')
GROUP BY key;

UPDATE "CatalogProduct" AS product
SET "category" = category."name"
FROM catalog_category_names AS legacy
JOIN "CatalogCategory" AS category
    ON category."key" = CASE WHEN legacy.key IN ('', 'a classificar') THEN 'sem categoria' ELSE legacy.key END
WHERE product."category" = legacy.original
    AND product."category" IS DISTINCT FROM category."name";

ALTER TABLE "CatalogProduct" ADD COLUMN "archivedAt" TIMESTAMP(3);
ALTER TABLE "CatalogProduct" ALTER COLUMN "category" SET DEFAULT 'Sem categoria';

CREATE INDEX "CatalogProduct_category_archivedAt_idx" ON "CatalogProduct"("category", "archivedAt");

ALTER TABLE "CatalogProduct" ADD CONSTRAINT "CatalogProduct_category_fkey"
    FOREIGN KEY ("category") REFERENCES "CatalogCategory"("name") ON DELETE RESTRICT ON UPDATE CASCADE;

COMMIT;
