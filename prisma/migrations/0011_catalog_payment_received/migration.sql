
ALTER TABLE "CatalogOrder" ADD COLUMN "paidAt" TIMESTAMP(3);
CREATE INDEX "CatalogOrder_status_paidAt_createdAt_idx" ON "CatalogOrder"("status", "paidAt", "createdAt");
