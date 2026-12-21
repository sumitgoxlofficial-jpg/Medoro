CREATE TABLE "AbdmNotification" (
  "receipt" TEXT PRIMARY KEY,
  "digest" TEXT NOT NULL,
  "sessionId" TEXT NOT NULL REFERENCES "AbdmSession"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "outboundId" TEXT NOT NULL,
  "delivered" BOOLEAN NOT NULL DEFAULT false,
  "lease" TIMESTAMP(3),
  "expiresAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "AbdmNotification_sessionId_idx" ON "AbdmNotification"("sessionId");
CREATE INDEX "AbdmNotification_expiresAt_idx" ON "AbdmNotification"("expiresAt");
ALTER TABLE public."AbdmNotification" ENABLE ROW LEVEL SECURITY;
