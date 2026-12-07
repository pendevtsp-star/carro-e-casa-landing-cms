CREATE TYPE "StoreAccountDirection" AS ENUM ('PAYABLE', 'RECEIVABLE');
CREATE TYPE "StorePurchaseStatus" AS ENUM ('DRAFT', 'ORDERED', 'RECEIVED', 'CLOSED', 'CANCELED');

CREATE TABLE "StoreSupplier" (
  "id" TEXT NOT NULL PRIMARY KEY, "name" TEXT NOT NULL, "taxId" TEXT,
  "contact" TEXT, "phone" TEXT, "email" TEXT, "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE UNIQUE INDEX "StoreSupplier_taxId_key" ON "StoreSupplier"("taxId");

CREATE TABLE "StorePurchase" (
  "id" TEXT NOT NULL PRIMARY KEY, "number" SERIAL NOT NULL, "requestId" TEXT NOT NULL,
  "supplierId" TEXT NOT NULL REFERENCES "StoreSupplier"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "status" "StorePurchaseStatus" NOT NULL DEFAULT 'DRAFT', "total" INTEGER NOT NULL,
  "expectedOn" DATE, "notes" TEXT, "createdBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  "orderedAt" TIMESTAMP(3), "endedAt" TIMESTAMP(3), "endReason" TEXT
);
CREATE UNIQUE INDEX "StorePurchase_number_key" ON "StorePurchase"("number");
CREATE UNIQUE INDEX "StorePurchase_requestId_key" ON "StorePurchase"("requestId");
CREATE INDEX "StorePurchase_status_createdAt_idx" ON "StorePurchase"("status", "createdAt");

CREATE TABLE "StorePurchaseLine" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "purchaseId" TEXT NOT NULL REFERENCES "StorePurchase"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "productId" TEXT NOT NULL, "code" TEXT NOT NULL, "name" TEXT NOT NULL,
  "quantity" INTEGER NOT NULL CHECK ("quantity" > 0),
  "received" INTEGER NOT NULL DEFAULT 0 CHECK ("received" >= 0 AND "received" <= "quantity"),
  "unitCost" INTEGER NOT NULL CHECK ("unitCost" >= 0)
);
CREATE UNIQUE INDEX "StorePurchaseLine_purchaseId_productId_key" ON "StorePurchaseLine"("purchaseId", "productId");

ALTER TABLE "StoreGoodsReceipt" ADD COLUMN "purchaseId" TEXT REFERENCES "StorePurchase"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "StoreGoodsReceipt_purchaseId_idx" ON "StoreGoodsReceipt"("purchaseId");

CREATE TABLE "StoreAccount" (
  "id" TEXT NOT NULL PRIMARY KEY, "requestId" TEXT NOT NULL, "direction" "StoreAccountDirection" NOT NULL,
  "description" TEXT NOT NULL, "counterparty" TEXT NOT NULL,
  "supplierId" TEXT REFERENCES "StoreSupplier"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "customerId" TEXT REFERENCES "StoreCustomer"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "receiptKey" TEXT REFERENCES "StoreGoodsReceipt"("key") ON DELETE RESTRICT ON UPDATE CASCADE,
  "amount" INTEGER NOT NULL CHECK ("amount" > 0),
  "settled" INTEGER NOT NULL DEFAULT 0 CHECK ("settled" >= 0 AND "settled" <= "amount"),
  "dueDate" DATE NOT NULL, "createdBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  "canceledAt" TIMESTAMP(3), "canceledBy" TEXT, "cancelReason" TEXT
);
CREATE UNIQUE INDEX "StoreAccount_requestId_key" ON "StoreAccount"("requestId");
CREATE UNIQUE INDEX "StoreAccount_receiptKey_key" ON "StoreAccount"("receiptKey");
CREATE INDEX "StoreAccount_direction_dueDate_idx" ON "StoreAccount"("direction", "dueDate");

CREATE TABLE "StoreSettlement" (
  "id" TEXT NOT NULL PRIMARY KEY, "requestId" TEXT NOT NULL, "amount" INTEGER NOT NULL CHECK ("amount" > 0),
  "accountId" TEXT NOT NULL REFERENCES "StoreAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "method" TEXT NOT NULL, "settledOn" DATE NOT NULL, "operator" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "reversedAt" TIMESTAMP(3), "reversedBy" TEXT, "reverseReason" TEXT
);
CREATE UNIQUE INDEX "StoreSettlement_requestId_key" ON "StoreSettlement"("requestId");
CREATE INDEX "StoreSettlement_accountId_settledOn_idx" ON "StoreSettlement"("accountId", "settledOn");
CREATE INDEX "StoreSettlement_settledOn_idx" ON "StoreSettlement"("settledOn");
