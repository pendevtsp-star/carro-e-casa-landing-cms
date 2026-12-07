ALTER TABLE "CatalogProduct" ADD COLUMN "hiperCode" TEXT;
CREATE UNIQUE INDEX "CatalogProduct_hiperCode_key" ON "CatalogProduct"("hiperCode");

ALTER TABLE "StoreCustomer"
  ALTER COLUMN "phone" DROP NOT NULL,
  ADD COLUMN "hiperCode" TEXT,
  ADD COLUMN "taxId" TEXT,
  ADD COLUMN "active" BOOLEAN NOT NULL DEFAULT true;

CREATE UNIQUE INDEX "StoreCustomer_hiperCode_key" ON "StoreCustomer"("hiperCode");
CREATE INDEX "StoreCustomer_phone_idx" ON "StoreCustomer"("phone");
DROP INDEX "StoreCustomer_phone_key";
CREATE UNIQUE INDEX "StoreCustomer_manual_phone_key" ON "StoreCustomer"("phone") WHERE "hiperCode" IS NULL;
