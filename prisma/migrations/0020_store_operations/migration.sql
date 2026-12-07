-- A catalog item keeps its current online stock until the first physical count.
ALTER TABLE "CatalogProduct" ADD COLUMN "physicalStock" INTEGER,
ADD COLUMN "barcode" TEXT,
ADD COLUMN "inventoryUnit" TEXT NOT NULL DEFAULT 'UN';
ALTER TABLE "CatalogProduct" ADD CONSTRAINT "CatalogProduct_physicalStock_nonnegative"
CHECK ("physicalStock" >= 0);
CREATE UNIQUE INDEX "CatalogProduct_barcode_key" ON "CatalogProduct"("barcode");

CREATE TYPE "StorePayment" AS ENUM ('CASH', 'PIX', 'DEBIT', 'CREDIT');
CREATE TYPE "StoreStockReason" AS ENUM ('COUNT', 'COUNTER_SALE', 'COUNTER_RETURN', 'ONLINE_SALE', 'ONLINE_RETURN');

CREATE TABLE "StoreCashSession" (
  "id" TEXT NOT NULL,
  "openedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "openedBy" TEXT NOT NULL,
  "openingCash" INTEGER NOT NULL,
  "closedAt" TIMESTAMP(3),
  "closedBy" TEXT,
  "countedCash" INTEGER,
  "expectedCash" INTEGER,
  CONSTRAINT "StoreCashSession_pkey" PRIMARY KEY ("id")
);

-- Only one register is in service in this release, including simultaneous opening requests.
CREATE UNIQUE INDEX "StoreCashSession_one_open" ON "StoreCashSession" ((1)) WHERE "closedAt" IS NULL;
CREATE INDEX "StoreCashSession_openedAt_idx" ON "StoreCashSession"("openedAt");

CREATE TABLE "StoreSale" (
  "id" TEXT NOT NULL,
  "number" SERIAL NOT NULL,
  "requestId" TEXT NOT NULL,
  "cashSessionId" TEXT NOT NULL,
  "payment" "StorePayment" NOT NULL,
  "subtotal" INTEGER NOT NULL,
  "discount" INTEGER NOT NULL,
  "total" INTEGER NOT NULL,
  "cashReceived" INTEGER,
  "installments" INTEGER,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "soldBy" TEXT NOT NULL,
  "returnedAt" TIMESTAMP(3),
  "returnedBy" TEXT,
  "returnReason" TEXT,
  "returnSessionId" TEXT,
  CONSTRAINT "StoreSale_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "StoreSale_cashSessionId_fkey" FOREIGN KEY ("cashSessionId") REFERENCES "StoreCashSession"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "StoreSale_returnSessionId_fkey" FOREIGN KEY ("returnSessionId") REFERENCES "StoreCashSession"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "StoreSale_number_key" ON "StoreSale"("number");
CREATE UNIQUE INDEX "StoreSale_requestId_key" ON "StoreSale"("requestId");
CREATE INDEX "StoreSale_cashSessionId_createdAt_idx" ON "StoreSale"("cashSessionId", "createdAt");
CREATE INDEX "StoreSale_returnSessionId_idx" ON "StoreSale"("returnSessionId");
CREATE INDEX "StoreSale_createdAt_idx" ON "StoreSale"("createdAt");

CREATE TABLE "StoreSaleLine" (
  "id" TEXT NOT NULL,
  "saleId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "quantity" INTEGER NOT NULL,
  "unitPrice" INTEGER NOT NULL,
  "components" JSONB NOT NULL,
  CONSTRAINT "StoreSaleLine_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "StoreSaleLine_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "StoreSale"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "StoreSaleLine_saleId_idx" ON "StoreSaleLine"("saleId");

CREATE TABLE "StoreStockMovement" (
  "id" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "kind" "StoreStockReason" NOT NULL,
  "difference" INTEGER NOT NULL,
  "balance" INTEGER NOT NULL,
  "note" TEXT,
  "operator" TEXT,
  "reference" TEXT,
  "onlineOrderId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StoreStockMovement_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "StoreStockMovement_productId_fkey" FOREIGN KEY ("productId") REFERENCES "CatalogProduct"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "StoreStockMovement_onlineOrderId_fkey" FOREIGN KEY ("onlineOrderId") REFERENCES "CatalogOrder"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "StoreStockMovement_createdAt_idx" ON "StoreStockMovement"("createdAt");
CREATE INDEX "StoreStockMovement_productId_createdAt_idx" ON "StoreStockMovement"("productId", "createdAt");
CREATE INDEX "StoreStockMovement_onlineOrderId_kind_idx" ON "StoreStockMovement"("onlineOrderId", "kind");
