ALTER TABLE "CatalogProduct" ADD COLUMN "reservedStock" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "CatalogProduct" ADD CONSTRAINT "CatalogProduct_reserved_stock_check"
  CHECK ("reservedStock" >= 0 AND ("reservedStock" = 0 OR ("physicalStock" IS NOT NULL AND "physicalStock" >= "reservedStock")));

ALTER TABLE "StoreQuote" ADD COLUMN "reservedAt" TIMESTAMP(3);
