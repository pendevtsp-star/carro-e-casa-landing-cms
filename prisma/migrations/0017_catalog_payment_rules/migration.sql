ALTER TABLE "CatalogSetting"
    ADD COLUMN "pixAllProducts" BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN "cardAllProducts" BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN "paymentPromotionStack" BOOLEAN;

ALTER TABLE "CatalogCategory"
    ADD COLUMN "pixRate" INTEGER,
    ADD COLUMN "cardRate" INTEGER,
    ADD COLUMN "paymentPromotionStack" BOOLEAN,
    ADD CONSTRAINT "CatalogCategory_payment_rates_valid"
        CHECK ("pixRate" BETWEEN 0 AND 9999 AND "cardRate" BETWEEN 0 AND 9999);
