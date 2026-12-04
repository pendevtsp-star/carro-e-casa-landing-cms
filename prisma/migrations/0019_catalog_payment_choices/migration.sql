ALTER TYPE "CatalogPayment" ADD VALUE 'DEBIT';
ALTER TYPE "CatalogPayment" ADD VALUE 'CREDIT';

ALTER TABLE "CatalogSetting"
    ADD COLUMN "debitEnabled" BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN "minimumInstallment" INTEGER NOT NULL DEFAULT 5000,
    ADD CONSTRAINT "CatalogSetting_minimumInstallment_positive" CHECK ("minimumInstallment" > 0);

UPDATE "CatalogSetting" SET "debitEnabled" = "cardEnabled";

ALTER TABLE "CatalogOrder" ADD COLUMN "minimumInstallment" INTEGER,
    ADD CONSTRAINT "CatalogOrder_minimumInstallment_positive" CHECK ("minimumInstallment" > 0);
