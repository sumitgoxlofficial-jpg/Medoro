-- Public applications to become an operating partner (landing page form), reviewed by Medoro.
-- CreateTable
CREATE TABLE "OpPartnerApplication" (
    "id" TEXT NOT NULL,
    "orgName" TEXT NOT NULL,
    "repName" TEXT NOT NULL,
    "designation" TEXT NOT NULL DEFAULT '',
    "email" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "city" TEXT NOT NULL DEFAULT '',
    "state" TEXT NOT NULL DEFAULT '',
    "orgType" TEXT NOT NULL DEFAULT '',
    "teamSize" TEXT NOT NULL DEFAULT '',
    "experience" TEXT NOT NULL DEFAULT '',
    "message" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'new',
    "note" TEXT NOT NULL DEFAULT '',
    "decidedBy" TEXT NOT NULL DEFAULT '',
    "decidedAt" TIMESTAMP(3),
    "partnerId" TEXT,
    "ip" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OpPartnerApplication_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "OpPartnerApplication_status_createdAt_idx" ON "OpPartnerApplication"("status", "createdAt");

-- CreateIndex
CREATE INDEX "OpPartnerApplication_email_idx" ON "OpPartnerApplication"("email");

ALTER TABLE public."OpPartnerApplication" ENABLE ROW LEVEL SECURITY;
