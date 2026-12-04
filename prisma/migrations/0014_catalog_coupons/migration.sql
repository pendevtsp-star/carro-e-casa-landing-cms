CREATE TYPE "CatalogCouponKind" AS ENUM ('PERCENT', 'FIXED');

CREATE TABLE "CatalogCoupon" (
  "code" TEXT NOT NULL,
  "kind" "CatalogCouponKind" NOT NULL,
  "amount" INTEGER NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT true,
  CONSTRAINT "CatalogCoupon_pkey" PRIMARY KEY ("code"),
  CONSTRAINT "CatalogCoupon_amount_check" CHECK ("amount" > 0 AND ("kind" <> 'PERCENT' OR "amount" <= 10000))
);

ALTER TABLE "CatalogOrder"
  ADD COLUMN "couponCode" TEXT,
  ADD COLUMN "couponDiscount" INTEGER NOT NULL DEFAULT 0,
  ADD CONSTRAINT "CatalogOrder_coupon_check"
    CHECK ("couponDiscount" >= 0 AND ("couponCode" IS NOT NULL OR "couponDiscount" = 0));
