-- API Setu x DigiLocker AuthPartner verification tables for MEDORO employees and reference partners only.
-- Pharmacy, distributor, and customer registration remain completely separate and unchanged.

CREATE TABLE "StaffIdentityVerification" (
    "staffId" TEXT NOT NULL,
    "actorKind" TEXT NOT NULL,
    "consentGivenAt" TIMESTAMP(3),
    "consentedScopes" TEXT NOT NULL DEFAULT '',
    "declaredCurrentAddress" TEXT NOT NULL DEFAULT '',
    "aadhaarLast4" TEXT NOT NULL DEFAULT '',
    "aadhaarVerifiedAt" TIMESTAMP(3),
    "aadhaarVerifiedBy" TEXT NOT NULL DEFAULT '',
    "aadhaarIssuerId" TEXT NOT NULL DEFAULT '',
    "aadhaarSignatureValid" BOOLEAN NOT NULL DEFAULT false,
    "panOptionalProvided" BOOLEAN NOT NULL DEFAULT false,
    "panMasked" TEXT NOT NULL DEFAULT '',
    "panStatus" TEXT NOT NULL DEFAULT 'absent',
    "panIssuerId" TEXT NOT NULL DEFAULT '',
    "panSignatureValid" BOOLEAN NOT NULL DEFAULT false,
    "panVerifiedAt" TIMESTAMP(3),
    "addressStatus" TEXT NOT NULL DEFAULT 'pending',
    "addressSource" TEXT NOT NULL DEFAULT '',
    "addressAltProofDocId" TEXT,
    "digilockerSubHash" TEXT NOT NULL DEFAULT '',
    "lastTokenRevokedAt" TIMESTAMP(3),
    "overallStatus" TEXT NOT NULL DEFAULT 'pending',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StaffIdentityVerification_pkey" PRIMARY KEY ("staffId")
);

CREATE TABLE "StaffIdentityAudit" (
    "id" TEXT NOT NULL,
    "staffId" TEXT NOT NULL,
    "actorKind" TEXT NOT NULL,
    "event" TEXT NOT NULL,
    "outcome" TEXT NOT NULL,
    "consentedScopes" TEXT NOT NULL DEFAULT '',
    "detailSafe" TEXT NOT NULL DEFAULT '',
    "ip" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StaffIdentityAudit_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "StaffIdentityAudit_staffId_createdAt_idx" ON "StaffIdentityAudit"("staffId", "createdAt");

ALTER TABLE "StaffIdentityVerification"
    ADD CONSTRAINT "StaffIdentityVerification_staffId_fkey"
    FOREIGN KEY ("staffId") REFERENCES "StaffUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "StaffIdentityAudit"
    ADD CONSTRAINT "StaffIdentityAudit_staffId_fkey"
    FOREIGN KEY ("staffId") REFERENCES "StaffUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "StaffIdentityVerification" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "StaffIdentityAudit" ENABLE ROW LEVEL SECURITY;
