-- Operating partners: outside organisations that manage Medoro sales employees and earn a monthly incentive.
-- CreateTable
CREATE TABLE "OpPartner" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "staffId" TEXT,
    "orgName" TEXT NOT NULL,
    "repName" TEXT NOT NULL,
    "designation" TEXT NOT NULL DEFAULT '',
    "email" TEXT NOT NULL,
    "phone" TEXT NOT NULL DEFAULT '',
    "address" TEXT NOT NULL DEFAULT '',
    "agreementRef" TEXT NOT NULL DEFAULT '',
    "agreementDate" DATE,
    "effectiveDate" DATE,
    "endDate" DATE,
    "noticeDays" INTEGER NOT NULL DEFAULT 30,
    "incentivePct" DECIMAL(5,2) NOT NULL DEFAULT 5,
    "tdsPct" DECIMAL(5,2) NOT NULL DEFAULT 2,
    "status" TEXT NOT NULL DEFAULT 'active',
    "passwordHash" TEXT NOT NULL,
    "mustChangePassword" BOOLEAN NOT NULL DEFAULT true,
    "tokenVersion" INTEGER NOT NULL DEFAULT 0,
    "lastLoginAt" TIMESTAMP(3),
    "createdBy" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OpPartner_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OpPartnerSession" (
    "id" TEXT NOT NULL,
    "partnerId" TEXT NOT NULL,
    "tokenVersion" INTEGER NOT NULL,
    "ip" TEXT,
    "userAgent" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "OpPartnerSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OpPartnerEmployee" (
    "id" TEXT NOT NULL,
    "partnerId" TEXT NOT NULL,
    "staffId" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "releasedAt" TIMESTAMP(3),
    "note" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "OpPartnerEmployee_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OpPartnerTarget" (
    "id" TEXT NOT NULL,
    "partnerId" TEXT NOT NULL,
    "staffId" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "targetPaise" INTEGER NOT NULL,
    "ackAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OpPartnerTarget_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OpPartnerReport" (
    "id" TEXT NOT NULL,
    "partnerId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "period" TEXT NOT NULL,
    "snapshot" JSONB NOT NULL DEFAULT '{}',
    "remarks" TEXT NOT NULL DEFAULT '',
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OpPartnerReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OpPartnerNote" (
    "id" TEXT NOT NULL,
    "partnerId" TEXT NOT NULL,
    "staffId" TEXT,
    "kind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'open',
    "reply" TEXT NOT NULL DEFAULT '',
    "repliedBy" TEXT NOT NULL DEFAULT '',
    "repliedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OpPartnerNote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OpPartnerCandidate" (
    "id" TEXT NOT NULL,
    "partnerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL DEFAULT '',
    "email" TEXT NOT NULL DEFAULT '',
    "role" TEXT NOT NULL DEFAULT 'Sales executive',
    "communication" INTEGER NOT NULL DEFAULT 0,
    "salesSkill" INTEGER NOT NULL DEFAULT 0,
    "customerSkill" INTEGER NOT NULL DEFAULT 0,
    "mockCall" TEXT NOT NULL DEFAULT '',
    "evaluation" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'recommended',
    "decisionNote" TEXT NOT NULL DEFAULT '',
    "decidedBy" TEXT NOT NULL DEFAULT '',
    "decidedAt" TIMESTAMP(3),
    "hrCandidateId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OpPartnerCandidate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OpPartnerStatement" (
    "id" TEXT NOT NULL,
    "partnerId" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "lines" JSONB NOT NULL DEFAULT '[]',
    "targetPaise" INTEGER NOT NULL DEFAULT 0,
    "salesPaise" INTEGER NOT NULL DEFAULT 0,
    "eligiblePaise" INTEGER NOT NULL DEFAULT 0,
    "ratePct" DECIMAL(5,2) NOT NULL,
    "grossPaise" INTEGER NOT NULL DEFAULT 0,
    "tdsPct" DECIMAL(5,2) NOT NULL,
    "tdsPaise" INTEGER NOT NULL DEFAULT 0,
    "netPaise" INTEGER NOT NULL DEFAULT 0,
    "note" TEXT NOT NULL DEFAULT '',
    "issuedAt" TIMESTAMP(3),
    "disputeNote" TEXT NOT NULL DEFAULT '',
    "disputedAt" TIMESTAMP(3),
    "reviewedAt" TIMESTAMP(3),
    "approvedAt" TIMESTAMP(3),
    "approvedBy" TEXT NOT NULL DEFAULT '',
    "invoiceNo" TEXT NOT NULL DEFAULT '',
    "invoiceDate" DATE,
    "invoicedAt" TIMESTAMP(3),
    "dueDate" DATE,
    "paidAt" TIMESTAMP(3),
    "paymentRef" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OpPartnerStatement_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "OpPartner_code_key" ON "OpPartner"("code");

-- CreateIndex
CREATE UNIQUE INDEX "OpPartner_staffId_key" ON "OpPartner"("staffId");

-- CreateIndex
CREATE UNIQUE INDEX "OpPartner_email_key" ON "OpPartner"("email");

-- CreateIndex
CREATE INDEX "OpPartnerSession_partnerId_idx" ON "OpPartnerSession"("partnerId");

-- CreateIndex
CREATE INDEX "OpPartnerEmployee_staffId_active_idx" ON "OpPartnerEmployee"("staffId", "active");

-- CreateIndex
CREATE UNIQUE INDEX "OpPartnerEmployee_partnerId_staffId_key" ON "OpPartnerEmployee"("partnerId", "staffId");

-- CreateIndex
CREATE UNIQUE INDEX "OpPartnerTarget_partnerId_staffId_month_key" ON "OpPartnerTarget"("partnerId", "staffId", "month");

-- CreateIndex
CREATE UNIQUE INDEX "OpPartnerReport_partnerId_kind_period_key" ON "OpPartnerReport"("partnerId", "kind", "period");

-- CreateIndex
CREATE INDEX "OpPartnerNote_partnerId_createdAt_idx" ON "OpPartnerNote"("partnerId", "createdAt");

-- CreateIndex
CREATE INDEX "OpPartnerCandidate_partnerId_status_idx" ON "OpPartnerCandidate"("partnerId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "OpPartnerStatement_partnerId_month_key" ON "OpPartnerStatement"("partnerId", "month");

-- AddForeignKey
ALTER TABLE "OpPartnerSession" ADD CONSTRAINT "OpPartnerSession_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "OpPartner"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OpPartnerEmployee" ADD CONSTRAINT "OpPartnerEmployee_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "OpPartner"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OpPartnerTarget" ADD CONSTRAINT "OpPartnerTarget_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "OpPartner"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OpPartnerReport" ADD CONSTRAINT "OpPartnerReport_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "OpPartner"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OpPartnerNote" ADD CONSTRAINT "OpPartnerNote_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "OpPartner"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OpPartnerCandidate" ADD CONSTRAINT "OpPartnerCandidate_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "OpPartner"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OpPartnerStatement" ADD CONSTRAINT "OpPartnerStatement_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "OpPartner"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Like every Medoro table: row level security on, so a hosted data API gets no rows.
ALTER TABLE public."OpPartner" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."OpPartnerSession" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."OpPartnerEmployee" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."OpPartnerTarget" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."OpPartnerReport" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."OpPartnerNote" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."OpPartnerCandidate" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."OpPartnerStatement" ENABLE ROW LEVEL SECURITY;
