CREATE TABLE "AbdmScan" (
  "id" SERIAL PRIMARY KEY,
  "outboundId" TEXT NOT NULL,
  "requestId" TEXT NOT NULL UNIQUE,
  "tenantId" TEXT NOT NULL REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "queueKey" TEXT NOT NULL,
  "digest" TEXT NOT NULL,
  "token" INTEGER,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "delivered" BOOLEAN NOT NULL DEFAULT false
);
CREATE INDEX "AbdmScan_queueKey_expiresAt_idx" ON "AbdmScan"("queueKey", "expiresAt");
CREATE INDEX "AbdmScan_expiresAt_idx" ON "AbdmScan"("expiresAt");
ALTER TABLE public."AbdmScan" ENABLE ROW LEVEL SECURITY;
