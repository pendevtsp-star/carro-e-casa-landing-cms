CREATE TABLE "StoreCarrier" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "taxId" TEXT,
    "contact" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "StoreCarrier_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "StoreCarrier_taxId_key" ON "StoreCarrier"("taxId");

ALTER TABLE "CatalogOrder" ADD COLUMN "carrierId" TEXT;
ALTER TABLE "CatalogOrder" ADD CONSTRAINT "CatalogOrder_carrierId_fkey" FOREIGN KEY ("carrierId") REFERENCES "StoreCarrier"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "CatalogOrder_carrierId_idx" ON "CatalogOrder"("carrierId");

ALTER TABLE "StorePurchase" ADD COLUMN "carrierId" TEXT;
ALTER TABLE "StorePurchase" ADD CONSTRAINT "StorePurchase_carrierId_fkey" FOREIGN KEY ("carrierId") REFERENCES "StoreCarrier"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "StorePurchase_carrierId_idx" ON "StorePurchase"("carrierId");

CREATE TABLE "StoreTeamMember" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "name" TEXT NOT NULL,
    "jobTitle" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "StoreTeamMember_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "StoreTeamMember_userId_key" ON "StoreTeamMember"("userId");
ALTER TABLE "StoreTeamMember" ADD CONSTRAINT "StoreTeamMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "AdminUser"("id") ON DELETE SET NULL ON UPDATE CASCADE;

INSERT INTO "StoreTeamMember" ("id", "userId", "name", "active", "createdAt", "updatedAt")
SELECT md5("id"), "id", "name", "isActive", "createdAt", CURRENT_TIMESTAMP FROM "AdminUser";
