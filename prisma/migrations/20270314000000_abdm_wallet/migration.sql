CREATE TABLE "AbdmWallet" (
  "sessionId" TEXT PRIMARY KEY REFERENCES "AbdmSession"("id") ON DELETE CASCADE,
  "transaction" TEXT NOT NULL UNIQUE,
  "discovery" TEXT NOT NULL UNIQUE,
  "init" TEXT UNIQUE,
  "confirmation" TEXT UNIQUE,
  "reference" TEXT NOT NULL UNIQUE,
  "outbound" TEXT NOT NULL,
  "stage" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "lease" TIMESTAMP(3),
  "attempts" INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX "AbdmWallet_expiresAt_idx" ON "AbdmWallet"("expiresAt");
