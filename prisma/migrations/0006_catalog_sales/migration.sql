-- CreateEnum
CREATE TYPE "CatalogPayment" AS ENUM ('PIX', 'CARD');

-- CreateEnum
CREATE TYPE "CatalogFulfillment" AS ENUM ('PICKUP', 'DELIVERY');

-- CreateEnum
CREATE TYPE "CatalogOrderStatus" AS ENUM ('PENDING', 'CONFIRMED', 'CANCELED');

-- CreateTable
CREATE TABLE "CatalogSetting" (
    "id" TEXT NOT NULL DEFAULT 'main',
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "pixEnabled" BOOLEAN NOT NULL DEFAULT false,
    "cardEnabled" BOOLEAN NOT NULL DEFAULT false,
    "pixRate" INTEGER NOT NULL DEFAULT 0,
    "cardRate" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "CatalogSetting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CatalogProduct" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "imageUrl" TEXT NOT NULL,
    "price" INTEGER NOT NULL,
    "stock" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT false,
    "featured" BOOLEAN NOT NULL DEFAULT false,
    "isKit" BOOLEAN NOT NULL DEFAULT false,
    "promotionPrice" INTEGER,
    "promotionStart" TIMESTAMP(3),
    "promotionEnd" TIMESTAMP(3),
    "pixDiscount" BOOLEAN NOT NULL DEFAULT false,
    "cardDiscount" BOOLEAN NOT NULL DEFAULT false,
    "stackDiscount" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "CatalogProduct_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CatalogKitComponent" (
    "kitId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,

    CONSTRAINT "CatalogKitComponent_pkey" PRIMARY KEY ("kitId","productId")
);

-- CreateTable
CREATE TABLE "CatalogDeliveryZone" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "district" TEXT NOT NULL,
    "fee" INTEGER NOT NULL,

    CONSTRAINT "CatalogDeliveryZone_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CatalogOrder" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "quoteKey" TEXT NOT NULL,
    "status" "CatalogOrderStatus" NOT NULL DEFAULT 'PENDING',
    "fulfillment" "CatalogFulfillment" NOT NULL,
    "payment" "CatalogPayment",
    "region" TEXT,
    "fee" INTEGER,
    "subtotal" INTEGER NOT NULL,
    "discount" INTEGER NOT NULL,
    "promotion" INTEGER NOT NULL,
    "total" INTEGER,
    "registered" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "confirmedAt" TIMESTAMP(3),

    CONSTRAINT "CatalogOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CatalogOrderLine" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unitPrice" INTEGER NOT NULL,
    "promotion" INTEGER NOT NULL,
    "discount" INTEGER NOT NULL,
    "components" JSONB NOT NULL,

    CONSTRAINT "CatalogOrderLine_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CatalogProduct_code_key" ON "CatalogProduct"("code");

-- CreateIndex
CREATE UNIQUE INDEX "CatalogProduct_slug_key" ON "CatalogProduct"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "CatalogDeliveryZone_key_key" ON "CatalogDeliveryZone"("key");

-- CreateIndex
CREATE UNIQUE INDEX "CatalogOrder_requestId_key" ON "CatalogOrder"("requestId");

-- CreateIndex
CREATE UNIQUE INDEX "CatalogOrder_code_key" ON "CatalogOrder"("code");

-- CreateIndex
CREATE INDEX "CatalogOrder_status_confirmedAt_idx" ON "CatalogOrder"("status", "confirmedAt");

-- CreateIndex
CREATE INDEX "CatalogOrder_createdAt_idx" ON "CatalogOrder"("createdAt");

-- CreateIndex
CREATE INDEX "CatalogOrderLine_orderId_idx" ON "CatalogOrderLine"("orderId");

-- AddForeignKey
ALTER TABLE "CatalogKitComponent" ADD CONSTRAINT "CatalogKitComponent_kitId_fkey" FOREIGN KEY ("kitId") REFERENCES "CatalogProduct"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CatalogKitComponent" ADD CONSTRAINT "CatalogKitComponent_productId_fkey" FOREIGN KEY ("productId") REFERENCES "CatalogProduct"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CatalogOrderLine" ADD CONSTRAINT "CatalogOrderLine_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "CatalogOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;


ALTER TABLE "CatalogProduct" ADD CONSTRAINT "CatalogProduct_stock_nonnegative" CHECK ("stock" >= 0);
ALTER TABLE "CatalogKitComponent" ADD CONSTRAINT "CatalogKitComponent_quantity_positive" CHECK ("quantity" > 0);
