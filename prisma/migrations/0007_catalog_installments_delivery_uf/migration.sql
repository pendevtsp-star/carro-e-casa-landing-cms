
ALTER TYPE "CatalogPayment" ADD VALUE 'CARD_INSTALLMENTS';

ALTER TABLE "CatalogSetting"
    ADD COLUMN "installmentsEnabled" BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN "maxInstallments" INTEGER NOT NULL DEFAULT 2;

ALTER TABLE "CatalogDeliveryZone" ADD COLUMN "state" TEXT NOT NULL DEFAULT 'AL';
UPDATE "CatalogDeliveryZone" SET "key" = 'AL|' || "key";

ALTER TABLE "CatalogOrder" ADD COLUMN "installments" INTEGER;
