ALTER TYPE "StoreStockReason" ADD VALUE 'GOODS_RECEIPT';

CREATE TABLE "StoreCustomer" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "StoreCustomer_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "StoreCustomer_phone_key" ON "StoreCustomer"("phone");
ALTER TABLE "StoreSale" ADD COLUMN "customerId" TEXT, ADD COLUMN "customerName" TEXT;
CREATE INDEX "StoreSale_customerId_createdAt_idx" ON "StoreSale"("customerId", "createdAt");
ALTER TABLE "StoreSale" ADD CONSTRAINT "StoreSale_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "StoreCustomer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "StoreGoodsReceipt" (
    "key" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "supplier" TEXT NOT NULL,
    "supplierTaxId" TEXT,
    "total" INTEGER NOT NULL,
    "lines" JSONB NOT NULL,
    "receivedBy" TEXT NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "StoreGoodsReceipt_pkey" PRIMARY KEY ("key")
);
CREATE INDEX "StoreGoodsReceipt_receivedAt_idx" ON "StoreGoodsReceipt"("receivedAt");
