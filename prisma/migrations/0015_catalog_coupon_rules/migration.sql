ALTER TABLE "CatalogCoupon"
  ADD COLUMN "validFrom" TIMESTAMP(3),
  ADD COLUMN "validUntil" TIMESTAMP(3),
  ADD COLUMN "minimumAmount" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "oncePerCustomer" BOOLEAN NOT NULL DEFAULT false,
  ADD CONSTRAINT "CatalogCoupon_rules_check" CHECK (
    "minimumAmount" >= 0 AND ("validFrom" IS NULL OR "validUntil" IS NULL OR "validFrom" < "validUntil")
  );

ALTER TABLE "CatalogOrder"
  ADD COLUMN "couponCustomerKey" TEXT,
  ADD COLUMN "couponSingleUse" BOOLEAN NOT NULL DEFAULT false,
  ADD CONSTRAINT "CatalogOrder_coupon_reservation_check" CHECK (
    NOT "couponSingleUse" OR ("couponCode" IS NOT NULL AND "couponCustomerKey" IS NOT NULL)
  );

CREATE INDEX "CatalogOrder_couponCode_couponCustomerKey_idx" ON "CatalogOrder" ("couponCode", "couponCustomerKey");
CREATE UNIQUE INDEX "CatalogOrder_coupon_once_per_customer"
  ON "CatalogOrder" ("couponCode", "couponCustomerKey")
  WHERE "couponSingleUse" AND "status" <> 'CANCELED';
