
CREATE TYPE "CatalogBuyerType" AS ENUM ('PERSON', 'COMPANY');
CREATE TYPE "CatalogInvoiceDelivery" AS ENUM ('WHATSAPP', 'EMAIL');

CREATE TABLE "CatalogCustomer" (
    "id" TEXT PRIMARY KEY,
    "phone" TEXT NOT NULL
);

CREATE TABLE "CatalogCustomerAccess" (
    "hash" TEXT PRIMARY KEY,
    "customerId" TEXT NOT NULL,
    "recovery" BOOLEAN NOT NULL DEFAULT false,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "CatalogCustomerAccess_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "CatalogCustomer"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "CatalogCustomerAccess_customerId_idx" ON "CatalogCustomerAccess"("customerId");
CREATE INDEX "CatalogCustomerAccess_expiresAt_idx" ON "CatalogCustomerAccess"("expiresAt");

ALTER TABLE "CatalogOrder"
    ADD COLUMN "buyerType" "CatalogBuyerType",
    ADD COLUMN "invoiceDelivery" "CatalogInvoiceDelivery",
    ADD COLUMN "invoiceIssuedAt" TIMESTAMP(3),
    ADD COLUMN "repeatCustomerId" TEXT,
    ADD COLUMN "repeatCnpj" TEXT,
    ADD COLUMN "repeatDetails" JSONB,
    ADD CONSTRAINT "CatalogOrder_repeatCustomerId_fkey" FOREIGN KEY ("repeatCustomerId") REFERENCES "CatalogCustomer"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "CatalogOrder_repeatCustomerId_confirmedAt_idx" ON "CatalogOrder"("repeatCustomerId", "confirmedAt");
CREATE INDEX "CatalogOrder_repeatCustomerId_repeatCnpj_confirmedAt_idx" ON "CatalogOrder"("repeatCustomerId", "repeatCnpj", "confirmedAt");
