CREATE TABLE "StoreReceiptSetting" (
  "id" TEXT NOT NULL DEFAULT 'main',
  "name" TEXT NOT NULL,
  "taxNumber" TEXT NOT NULL,
  "address" TEXT NOT NULL,
  "phone" TEXT NOT NULL,
  "footer" TEXT NOT NULL,
  "paperWidth" INTEGER NOT NULL DEFAULT 80,
  "showCode" BOOLEAN NOT NULL DEFAULT true,
  "showSeller" BOOLEAN NOT NULL DEFAULT true,
  CONSTRAINT "StoreReceiptSetting_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "StoreReceiptSetting_paperWidth_check" CHECK ("paperWidth" IN (58, 80))
);

CREATE TABLE "StoreProductPricing" (
  "productId" TEXT NOT NULL,
  "purchaseCost" INTEGER NOT NULL,
  "purchaseFees" INTEGER NOT NULL,
  "overhead" INTEGER NOT NULL,
  "taxes" INTEGER NOT NULL,
  "sellingFees" INTEGER NOT NULL,
  "profitMargin" INTEGER NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "updatedBy" TEXT NOT NULL,
  CONSTRAINT "StoreProductPricing_pkey" PRIMARY KEY ("productId"),
  CONSTRAINT "StoreProductPricing_productId_fkey" FOREIGN KEY ("productId") REFERENCES "CatalogProduct"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "StoreQuote" (
  "id" TEXT NOT NULL,
  "number" SERIAL NOT NULL,
  "requestId" TEXT NOT NULL,
  "customer" TEXT,
  "phone" TEXT,
  "validUntil" DATE,
  "paymentNote" TEXT,
  "notes" TEXT,
  "subtotal" INTEGER NOT NULL,
  "discount" INTEGER NOT NULL,
  "deliveryFee" INTEGER NOT NULL,
  "total" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "createdBy" TEXT NOT NULL,
  "canceledAt" TIMESTAMP(3),
  CONSTRAINT "StoreQuote_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "StoreQuote_number_key" ON "StoreQuote"("number");
CREATE UNIQUE INDEX "StoreQuote_requestId_key" ON "StoreQuote"("requestId");
CREATE INDEX "StoreQuote_createdAt_idx" ON "StoreQuote"("createdAt");
CREATE INDEX "StoreQuote_customer_idx" ON "StoreQuote"("customer");

CREATE TABLE "StoreQuoteLine" (
  "id" TEXT NOT NULL,
  "quoteId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "quantity" INTEGER NOT NULL,
  "unitPrice" INTEGER NOT NULL,
  "components" JSONB NOT NULL,
  CONSTRAINT "StoreQuoteLine_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "StoreQuoteLine_quoteId_fkey" FOREIGN KEY ("quoteId") REFERENCES "StoreQuote"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "StoreQuoteLine_quoteId_idx" ON "StoreQuoteLine"("quoteId");

ALTER TABLE "StoreSale" ADD COLUMN "quoteId" TEXT,
ADD COLUMN "deliveryFee" INTEGER NOT NULL DEFAULT 0;
CREATE UNIQUE INDEX "StoreSale_quoteId_key" ON "StoreSale"("quoteId");
ALTER TABLE "StoreSale" ADD CONSTRAINT "StoreSale_quoteId_fkey" FOREIGN KEY ("quoteId") REFERENCES "StoreQuote"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
