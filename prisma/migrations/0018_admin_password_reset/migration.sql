ALTER TABLE "AdminUser"
    ADD COLUMN "passwordVersion" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN "passwordResetHash" TEXT,
    ADD COLUMN "passwordResetUntil" TIMESTAMP(3);

CREATE UNIQUE INDEX "AdminUser_passwordResetHash_key" ON "AdminUser"("passwordResetHash");
