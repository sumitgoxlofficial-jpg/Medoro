-- Medoro HMS Phase 8: Billing, Finance, Insurance/TPA & Configurable Beneficiary Management

CREATE TABLE "HospitalTariffPlan" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "planType" TEXT NOT NULL,
    "discountPct" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT "HospitalTariffPlan_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "HospitalServiceItem" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "baseRatePaise" BIGINT NOT NULL,
    "taxPct" INTEGER NOT NULL DEFAULT 0,
    "isPackage" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT "HospitalServiceItem_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "BeneficiaryCategoryRule" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "employmentTypes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "maxDependents" INTEGER NOT NULL DEFAULT 4,
    "childMaxAgeYears" INTEGER NOT NULL DEFAULT 25,
    "spouseEligible" BOOLEAN NOT NULL DEFAULT true,
    "retiredEligible" BOOLEAN NOT NULL DEFAULT true,
    "annualLimitPaise" BIGINT NOT NULL DEFAULT 0,
    "coPayPct" INTEGER NOT NULL DEFAULT 0,
    "requiresReferralAuth" BOOLEAN NOT NULL DEFAULT false,
    "opdCovered" BOOLEAN NOT NULL DEFAULT true,
    "ipdCovered" BOOLEAN NOT NULL DEFAULT true,
    "roomEntitlement" TEXT NOT NULL DEFAULT 'general',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "BeneficiaryCategoryRule_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "EmployeeBeneficiary" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "patientId" TEXT,
    "categoryRuleId" TEXT NOT NULL,
    "employeeHealthId" TEXT NOT NULL,
    "employeeNumber" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "employmentStatus" TEXT NOT NULL,
    "relationship" TEXT NOT NULL DEFAULT 'self',
    "sponsorEmployeeNo" TEXT,
    "dob" DATE,
    "annualUsedPaise" BIGINT NOT NULL DEFAULT 0,
    "eligibilityStatus" TEXT NOT NULL DEFAULT 'eligible',
    "validUntil" DATE,
    "lastScreeningDate" DATE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "EmployeeBeneficiary_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ReferralAuthorization" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "beneficiaryId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "authNo" TEXT NOT NULL,
    "referredHospitalName" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "approvedLimitPaise" BIGINT NOT NULL,
    "validUntil" DATE NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'approved',
    "approvedBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ReferralAuthorization_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "HospitalInvoice" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "admissionId" TEXT,
    "tariffPlanId" TEXT,
    "beneficiaryId" TEXT,
    "invoiceNo" TEXT NOT NULL,
    "billingType" TEXT NOT NULL DEFAULT 'opd',
    "subtotalPaise" BIGINT NOT NULL,
    "discountPaise" BIGINT NOT NULL DEFAULT 0,
    "taxPaise" BIGINT NOT NULL DEFAULT 0,
    "netPaise" BIGINT NOT NULL,
    "corporateSharePaise" BIGINT NOT NULL DEFAULT 0,
    "patientSharePaise" BIGINT NOT NULL,
    "paidPaise" BIGINT NOT NULL DEFAULT 0,
    "duePaise" BIGINT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'finalized',
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "HospitalInvoice_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "HospitalInvoiceLine" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "serviceItemId" TEXT,
    "description" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "qty" INTEGER NOT NULL DEFAULT 1,
    "unitRatePaise" BIGINT NOT NULL,
    "totalPaise" BIGINT NOT NULL,
    "coveredByPlan" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "HospitalInvoiceLine_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "HospitalPayment" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "receiptNo" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'payment',
    "mode" TEXT NOT NULL,
    "amountPaise" BIGINT NOT NULL,
    "referenceNo" TEXT,
    "cashierId" TEXT NOT NULL,
    "cashierName" TEXT NOT NULL,
    "reconciledAt" TIMESTAMP(3),
    "paidAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "HospitalPayment_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "InsuranceTpaProvider" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "tpaType" TEXT NOT NULL DEFAULT 'insurance',
    "phone" TEXT,
    "email" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT "InsuranceTpaProvider_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "InsuranceClaim" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "invoiceId" TEXT,
    "admissionId" TEXT,
    "claimNo" TEXT NOT NULL,
    "policyNumber" TEXT NOT NULL,
    "preauthAmountPaise" BIGINT NOT NULL DEFAULT 0,
    "claimedAmountPaise" BIGINT NOT NULL,
    "approvedAmountPaise" BIGINT NOT NULL DEFAULT 0,
    "settledAmountPaise" BIGINT NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'preauth_requested',
    "rejectionReason" TEXT,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "settledAt" TIMESTAMP(3),
    CONSTRAINT "InsuranceClaim_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "HospitalTariffPlan_tenantId_code_key" ON "HospitalTariffPlan"("tenantId", "code");
CREATE UNIQUE INDEX "HospitalServiceItem_tenantId_code_key" ON "HospitalServiceItem"("tenantId", "code");
CREATE INDEX "HospitalServiceItem_tenantId_category_active_idx" ON "HospitalServiceItem"("tenantId", "category", "active");
CREATE UNIQUE INDEX "BeneficiaryCategoryRule_organizationId_code_key" ON "BeneficiaryCategoryRule"("organizationId", "code");
CREATE INDEX "BeneficiaryCategoryRule_tenantId_active_idx" ON "BeneficiaryCategoryRule"("tenantId", "active");
CREATE UNIQUE INDEX "EmployeeBeneficiary_organizationId_employeeHealthId_key" ON "EmployeeBeneficiary"("organizationId", "employeeHealthId");
CREATE INDEX "EmployeeBeneficiary_tenantId_employeeNumber_idx" ON "EmployeeBeneficiary"("tenantId", "employeeNumber");
CREATE UNIQUE INDEX "ReferralAuthorization_tenantId_authNo_key" ON "ReferralAuthorization"("tenantId", "authNo");
CREATE INDEX "ReferralAuthorization_tenantId_beneficiaryId_idx" ON "ReferralAuthorization"("tenantId", "beneficiaryId");
CREATE UNIQUE INDEX "HospitalInvoice_organizationId_invoiceNo_key" ON "HospitalInvoice"("organizationId", "invoiceNo");
CREATE INDEX "HospitalInvoice_tenantId_hospitalId_status_createdAt_idx" ON "HospitalInvoice"("tenantId", "hospitalId", "status", "createdAt");
CREATE INDEX "HospitalInvoiceLine_tenantId_invoiceId_idx" ON "HospitalInvoiceLine"("tenantId", "invoiceId");
CREATE UNIQUE INDEX "HospitalPayment_tenantId_receiptNo_key" ON "HospitalPayment"("tenantId", "receiptNo");
CREATE INDEX "HospitalPayment_tenantId_hospitalId_paidAt_idx" ON "HospitalPayment"("tenantId", "hospitalId", "paidAt");
CREATE UNIQUE INDEX "InsuranceTpaProvider_tenantId_code_key" ON "InsuranceTpaProvider"("tenantId", "code");
CREATE UNIQUE INDEX "InsuranceClaim_tenantId_claimNo_key" ON "InsuranceClaim"("tenantId", "claimNo");
CREATE INDEX "InsuranceClaim_tenantId_hospitalId_status_idx" ON "InsuranceClaim"("tenantId", "hospitalId", "status");

ALTER TABLE "BeneficiaryCategoryRule" ADD CONSTRAINT "BeneficiaryCategoryRule_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "HospitalOrganization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "EmployeeBeneficiary" ADD CONSTRAINT "EmployeeBeneficiary_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "HospitalOrganization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "EmployeeBeneficiary" ADD CONSTRAINT "EmployeeBeneficiary_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "EmployeeBeneficiary" ADD CONSTRAINT "EmployeeBeneficiary_categoryRuleId_fkey" FOREIGN KEY ("categoryRuleId") REFERENCES "BeneficiaryCategoryRule"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ReferralAuthorization" ADD CONSTRAINT "ReferralAuthorization_beneficiaryId_fkey" FOREIGN KEY ("beneficiaryId") REFERENCES "EmployeeBeneficiary"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ReferralAuthorization" ADD CONSTRAINT "ReferralAuthorization_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "HospitalInvoice" ADD CONSTRAINT "HospitalInvoice_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "HospitalOrganization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "HospitalInvoice" ADD CONSTRAINT "HospitalInvoice_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "HospitalInvoice" ADD CONSTRAINT "HospitalInvoice_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "HospitalInvoice" ADD CONSTRAINT "HospitalInvoice_admissionId_fkey" FOREIGN KEY ("admissionId") REFERENCES "IpdAdmission"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "HospitalInvoice" ADD CONSTRAINT "HospitalInvoice_tariffPlanId_fkey" FOREIGN KEY ("tariffPlanId") REFERENCES "HospitalTariffPlan"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "HospitalInvoice" ADD CONSTRAINT "HospitalInvoice_beneficiaryId_fkey" FOREIGN KEY ("beneficiaryId") REFERENCES "EmployeeBeneficiary"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "HospitalInvoiceLine" ADD CONSTRAINT "HospitalInvoiceLine_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "HospitalInvoice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "HospitalInvoiceLine" ADD CONSTRAINT "HospitalInvoiceLine_serviceItemId_fkey" FOREIGN KEY ("serviceItemId") REFERENCES "HospitalServiceItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "HospitalPayment" ADD CONSTRAINT "HospitalPayment_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "HospitalInvoice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "InsuranceClaim" ADD CONSTRAINT "InsuranceClaim_providerId_fkey" FOREIGN KEY ("providerId") REFERENCES "InsuranceTpaProvider"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "InsuranceClaim" ADD CONSTRAINT "InsuranceClaim_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "InsuranceClaim" ADD CONSTRAINT "InsuranceClaim_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "HospitalInvoice"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "InsuranceClaim" ADD CONSTRAINT "InsuranceClaim_admissionId_fkey" FOREIGN KEY ("admissionId") REFERENCES "IpdAdmission"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "HospitalTariffPlan" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "HospitalServiceItem" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "BeneficiaryCategoryRule" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "EmployeeBeneficiary" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ReferralAuthorization" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "HospitalInvoice" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "HospitalInvoiceLine" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "HospitalPayment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "InsuranceTpaProvider" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "InsuranceClaim" ENABLE ROW LEVEL SECURITY;
