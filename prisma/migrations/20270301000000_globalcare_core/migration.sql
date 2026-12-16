-- MEDORO GlobalCare AI: Multi-Tenant Medical Tourism Operating System schema (forward-only).
-- All operational tables enforce tenantId isolation; monetary amounts use BIGINT minor currency units.

CREATE TYPE "GcRole" AS ENUM (
  'SUPER_ADMIN',
  'ORG_ADMIN',
  'OPS_MANAGER',
  'PATIENT_COORDINATOR',
  'SALES_EXEC',
  'FINANCE_MANAGER',
  'HOSPITAL_ADMIN',
  'CLINICAL_REVIEWER',
  'AGENT_PARTNER',
  'PATIENT'
);

CREATE TYPE "GcHospitalVerificationStatus" AS ENUM (
  'pending_submission',
  'under_review',
  'verified',
  'rejected'
);

CREATE TYPE "GcFinanceModel" AS ENUM (
  'hospital_direct',
  'coordinated_authorized'
);

CREATE TABLE "GcTenant" (
  "id" TEXT NOT NULL,
  "linkedTenantId" TEXT,
  "slug" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "operatingMode" TEXT NOT NULL DEFAULT 'saas_operator',
  "planTier" TEXT NOT NULL DEFAULT 'growth',
  "primaryCurrency" TEXT NOT NULL DEFAULT 'USD',
  "branding" JSONB NOT NULL DEFAULT '{}',
  "workflowConfig" JSONB NOT NULL DEFAULT '{}',
  "commissionDefaults" JSONB NOT NULL DEFAULT '{}',
  "settings" JSONB NOT NULL DEFAULT '{}',
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "GcTenant_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "GcUser" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "linkedUserId" TEXT,
  "email" TEXT NOT NULL,
  "passwordHash" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "phone" TEXT,
  "role" "GcRole" NOT NULL DEFAULT 'PATIENT',
  "countryCode" TEXT,
  "language" TEXT NOT NULL DEFAULT 'en',
  "mfaEnabled" BOOLEAN NOT NULL DEFAULT false,
  "hospitalId" TEXT,
  "agentId" TEXT,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "GcUser_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "GcCountry" (
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "region" TEXT NOT NULL,
  "visaEligible" BOOLEAN NOT NULL DEFAULT true,
  "flightLowUsd" INTEGER NOT NULL,
  "flightHighUsd" INTEGER NOT NULL,
  "stayLowUsdPerDay" INTEGER NOT NULL,
  "stayHighUsdPerDay" INTEGER NOT NULL,
  "defaultCurrency" TEXT NOT NULL,
  "supportedLanguages" TEXT[],
  "advisoryNotes" TEXT,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "GcCountry_pkey" PRIMARY KEY ("code")
);

CREATE TABLE "GcCurrencyRate" (
  "currency" TEXT NOT NULL,
  "symbol" TEXT NOT NULL,
  "unitsPerInr" DOUBLE PRECISION NOT NULL,
  "inrPerUnit" DOUBLE PRECISION NOT NULL,
  "source" TEXT NOT NULL DEFAULT 'indicative_reference',
  "isLiveFeed" BOOLEAN NOT NULL DEFAULT false,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "GcCurrencyRate_pkey" PRIMARY KEY ("currency")
);

CREATE TABLE "GcHospital" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "legalName" TEXT NOT NULL,
  "displayName" TEXT NOT NULL,
  "city" TEXT NOT NULL,
  "state" TEXT NOT NULL,
  "address" TEXT NOT NULL,
  "verificationStatus" "GcHospitalVerificationStatus" NOT NULL DEFAULT 'pending_submission',
  "accreditationBody" TEXT,
  "accreditationRef" TEXT,
  "authorizedRepName" TEXT NOT NULL,
  "authorizedRepEmail" TEXT NOT NULL,
  "internationalDeskPhone" TEXT,
  "specialties" TEXT[],
  "languagesSupported" TEXT[],
  "intlBedsCount" INTEGER NOT NULL DEFAULT 0,
  "avgResponseHours" INTEGER NOT NULL DEFAULT 24,
  "responseSlaHours" INTEGER NOT NULL DEFAULT 48,
  "verifiedAt" TIMESTAMP(3),
  "verifiedByUserId" TEXT,
  "verificationNotes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "GcHospital_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "GcHospitalBranch" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "hospitalId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "city" TEXT NOT NULL,
  "address" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "GcHospitalBranch_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "GcDoctor" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "hospitalId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "specialtySlug" TEXT NOT NULL,
  "qualifications" TEXT NOT NULL,
  "yearsExperience" INTEGER NOT NULL DEFAULT 10,
  "languages" TEXT[],
  "teleconsultReady" BOOLEAN NOT NULL DEFAULT true,
  "verified" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "GcDoctor_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "GcTreatmentPackage" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "hospitalId" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "specialtySlug" TEXT NOT NULL,
  "procedureName" TEXT NOT NULL,
  "priceMinInrMinor" BIGINT NOT NULL,
  "priceMaxInrMinor" BIGINT NOT NULL,
  "priceKind" TEXT NOT NULL DEFAULT 'indicative_range',
  "expectedStayDays" INTEGER NOT NULL,
  "expectedRecoveryDays" INTEGER NOT NULL,
  "inclusions" TEXT[],
  "exclusions" TEXT[],
  "lastVerifiedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "active" BOOLEAN NOT NULL DEFAULT true,
  CONSTRAINT "GcTreatmentPackage_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "GcPatient" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "patientRef" TEXT NOT NULL,
  "userId" TEXT,
  "fullName" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "phone" TEXT,
  "countryCode" TEXT NOT NULL,
  "preferredLanguage" TEXT NOT NULL DEFAULT 'en',
  "preferredChannel" TEXT NOT NULL DEFAULT 'whatsapp',
  "preferredCurrency" TEXT NOT NULL DEFAULT 'USD',
  "passportCountry" TEXT,
  "emailVerified" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "GcPatient_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "GcPatientConsent" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "patientId" TEXT NOT NULL,
  "purpose" TEXT NOT NULL,
  "granted" BOOLEAN NOT NULL,
  "policyVersion" TEXT NOT NULL DEFAULT 'DPDP-2026.1',
  "ipAddress" TEXT,
  "grantedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "revokedAt" TIMESTAMP(3),
  CONSTRAINT "GcPatientConsent_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "GcMedicalCase" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "caseNumber" TEXT NOT NULL,
  "patientId" TEXT NOT NULL,
  "specialtySlug" TEXT NOT NULL,
  "procedureRequested" TEXT NOT NULL,
  "cityPreference" TEXT,
  "budgetTier" TEXT NOT NULL DEFAULT 'standard',
  "stage" TEXT NOT NULL DEFAULT 'NEW_ENQUIRY',
  "leadScore" INTEGER NOT NULL DEFAULT 50,
  "leadSource" TEXT NOT NULL DEFAULT 'website',
  "utmSource" TEXT,
  "utmCampaign" TEXT,
  "assignedCoordinatorId" TEXT,
  "hospitalShareConsent" BOOLEAN NOT NULL DEFAULT false,
  "clinicalSummary" JSONB,
  "aiSummaryExtracted" BOOLEAN NOT NULL DEFAULT true,
  "clinicianVerifiedBy" TEXT,
  "estimateSnapshot" JSONB,
  "closedReason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "GcMedicalCase_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "GcMedicalDocument" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "caseId" TEXT NOT NULL,
  "fileName" TEXT NOT NULL,
  "mimeType" TEXT NOT NULL,
  "bytesSize" INTEGER NOT NULL,
  "storageKey" TEXT NOT NULL,
  "docCategory" TEXT NOT NULL DEFAULT 'lab_report',
  "ocrStatus" TEXT NOT NULL DEFAULT 'pending',
  "aiExtractedData" JSONB,
  "aiExtractedFlag" BOOLEAN NOT NULL DEFAULT true,
  "humanReviewRequired" BOOLEAN NOT NULL DEFAULT true,
  "verifiedByClinician" BOOLEAN NOT NULL DEFAULT false,
  "uploadedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "GcMedicalDocument_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "GcHospitalQuotation" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "caseId" TEXT NOT NULL,
  "hospitalId" TEXT NOT NULL,
  "doctorName" TEXT,
  "procedureName" TEXT NOT NULL,
  "roomCategory" TEXT NOT NULL DEFAULT 'Private Single Room',
  "currency" TEXT NOT NULL DEFAULT 'USD',
  "consultationMinor" BIGINT NOT NULL,
  "investigationsMinor" BIGINT NOT NULL,
  "procedureMinor" BIGINT NOT NULL,
  "roomIcuMinor" BIGINT NOT NULL,
  "medicinesConsumablesMinor" BIGINT NOT NULL,
  "otherChargesMinor" BIGINT NOT NULL,
  "totalMinMinor" BIGINT NOT NULL,
  "totalMaxMinor" BIGINT NOT NULL,
  "expectedStayDays" INTEGER NOT NULL,
  "expectedRecoveryDays" INTEGER NOT NULL,
  "inclusions" TEXT[],
  "exclusions" TEXT[],
  "priceNature" TEXT NOT NULL DEFAULT 'provisional_estimate',
  "quoteStatus" TEXT NOT NULL DEFAULT 'submitted_by_hospital',
  "validUntil" TIMESTAMP(3) NOT NULL,
  "authorizedBy" TEXT NOT NULL,
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "GcHospitalQuotation_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "GcProposal" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "caseId" TEXT NOT NULL,
  "quotationIds" TEXT[],
  "tripBudgetJson" JSONB NOT NULL,
  "operatorNotes" TEXT,
  "status" TEXT NOT NULL DEFAULT 'draft',
  "acceptedQuoteId" TEXT,
  "sentAt" TIMESTAMP(3),
  "respondedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "GcProposal_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "GcBooking" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "bookingRef" TEXT NOT NULL,
  "caseId" TEXT NOT NULL,
  "hospitalId" TEXT NOT NULL,
  "quotationId" TEXT NOT NULL,
  "admissionDate" TIMESTAMP(3),
  "dischargeDate" TIMESTAMP(3),
  "status" TEXT NOT NULL DEFAULT 'confirmed',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "GcBooking_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "GcJourneyStage" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "caseId" TEXT NOT NULL,
  "stageCode" TEXT NOT NULL,
  "orderIndex" INTEGER NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'pending',
  "assignedToId" TEXT,
  "dueAt" TIMESTAMP(3),
  "completedAt" TIMESTAMP(3),
  "checklistJson" JSONB NOT NULL DEFAULT '[]',
  "escalated" BOOLEAN NOT NULL DEFAULT false,
  "notes" TEXT,
  CONSTRAINT "GcJourneyStage_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "GcTravelPlan" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "caseId" TEXT NOT NULL,
  "flightCarrier" TEXT,
  "flightPnr" TEXT,
  "arrivalAt" TIMESTAMP(3),
  "returnAt" TIMESTAMP(3),
  "airportPickupStatus" TEXT NOT NULL DEFAULT 'pending',
  "driverName" TEXT,
  "vehicleDetails" TEXT,
  "hotelName" TEXT,
  "hotelDistanceKm" DOUBLE PRECISION,
  "hotelStatus" TEXT NOT NULL DEFAULT 'pending',
  "interpreterLanguage" TEXT,
  "interpreterName" TEXT,
  "priceSource" TEXT NOT NULL DEFAULT 'indicative_estimate',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "GcTravelPlan_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "GcVisaCase" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "caseId" TEXT NOT NULL,
  "visaType" TEXT NOT NULL DEFAULT 'e_medical',
  "attendantCount" INTEGER NOT NULL DEFAULT 1,
  "hospitalInviteIssued" BOOLEAN NOT NULL DEFAULT false,
  "hospitalInviteRef" TEXT,
  "applicationRef" TEXT,
  "status" TEXT NOT NULL DEFAULT 'checklist_pending',
  "checklistJson" JSONB NOT NULL DEFAULT '[]',
  "expiresAt" TIMESTAMP(3),
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "GcVisaCase_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "GcAgent" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "agentCode" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "organizationName" TEXT,
  "countryCode" TEXT NOT NULL,
  "territory" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "phone" TEXT NOT NULL,
  "partnerType" TEXT NOT NULL DEFAULT 'independent_facilitator',
  "verificationStatus" TEXT NOT NULL DEFAULT 'pending',
  "agreementRef" TEXT,
  "agreementSigned" BOOLEAN NOT NULL DEFAULT false,
  "referralSlug" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "GcAgent_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "GcReferralLead" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "agentId" TEXT NOT NULL,
  "caseId" TEXT NOT NULL,
  "utmTag" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "GcReferralLead_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "GcCommissionRule" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "agentId" TEXT,
  "name" TEXT NOT NULL,
  "rateBps" INTEGER NOT NULL,
  "requiresSignedAgreement" BOOLEAN NOT NULL DEFAULT true,
  "requiresCollectedFunds" BOOLEAN NOT NULL DEFAULT true,
  "excludedCategories" TEXT[],
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "GcCommissionRule_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "GcCommissionLedger" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "agentId" TEXT NOT NULL,
  "caseId" TEXT NOT NULL,
  "invoiceId" TEXT NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'USD',
  "grossBaseMinor" BIGINT NOT NULL,
  "commissionMinor" BIGINT NOT NULL,
  "eligible" BOOLEAN NOT NULL DEFAULT false,
  "ineligibleReason" TEXT,
  "payoutStatus" TEXT NOT NULL DEFAULT 'pending_verification',
  "settledAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "GcCommissionLedger_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "GcInvoice" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "invoiceNo" TEXT NOT NULL,
  "caseId" TEXT NOT NULL,
  "financeModel" "GcFinanceModel" NOT NULL DEFAULT 'hospital_direct',
  "billedToType" TEXT NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'USD',
  "hospitalTreatmentMinor" BIGINT NOT NULL DEFAULT 0,
  "coordinationFeeMinor" BIGINT NOT NULL DEFAULT 0,
  "travelLodgingMinor" BIGINT NOT NULL DEFAULT 0,
  "taxMinor" BIGINT NOT NULL DEFAULT 0,
  "totalMinor" BIGINT NOT NULL,
  "paidMinor" BIGINT NOT NULL DEFAULT 0,
  "refundedMinor" BIGINT NOT NULL DEFAULT 0,
  "status" TEXT NOT NULL DEFAULT 'issued',
  "exchangeRateToInr" DOUBLE PRECISION NOT NULL DEFAULT 84.0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "GcInvoice_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "GcPayment" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "invoiceId" TEXT NOT NULL,
  "provider" TEXT NOT NULL DEFAULT 'razorpay',
  "providerRef" TEXT,
  "currency" TEXT NOT NULL DEFAULT 'USD',
  "amountMinor" BIGINT NOT NULL,
  "direction" TEXT NOT NULL DEFAULT 'inbound',
  "verified" BOOLEAN NOT NULL DEFAULT false,
  "recordedById" TEXT,
  "paidAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "GcPayment_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "GcFollowUpPlan" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "caseId" TEXT NOT NULL,
  "patientId" TEXT NOT NULL,
  "dischargeSummaryKey" TEXT,
  "teleconsultAt" TIMESTAMP(3),
  "physioSchedule" TEXT,
  "localDoctorName" TEXT,
  "localDoctorEmail" TEXT,
  "checkInStatus" TEXT NOT NULL DEFAULT 'scheduled',
  "recoveryNotes" TEXT,
  "escalatedFlag" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "GcFollowUpPlan_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "GcSupportTicket" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "patientId" TEXT NOT NULL,
  "subject" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'open',
  "priority" TEXT NOT NULL DEFAULT 'normal',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "GcSupportTicket_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "GcCampaign" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "countryCode" TEXT NOT NULL,
  "specialtySlug" TEXT NOT NULL,
  "channel" TEXT NOT NULL,
  "utmCampaign" TEXT NOT NULL,
  "budgetMinor" BIGINT NOT NULL DEFAULT 0,
  "currency" TEXT NOT NULL DEFAULT 'USD',
  "leadsCount" INTEGER NOT NULL DEFAULT 0,
  "bookingsCount" INTEGER NOT NULL DEFAULT 0,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "GcCampaign_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "GcMessage" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "caseId" TEXT NOT NULL,
  "senderRole" "GcRole" NOT NULL,
  "senderName" TEXT NOT NULL,
  "channel" TEXT NOT NULL DEFAULT 'portal',
  "language" TEXT NOT NULL DEFAULT 'en',
  "body" TEXT NOT NULL,
  "aiGenerated" BOOLEAN NOT NULL DEFAULT false,
  "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "GcMessage_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "GcAiAgentConfig" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "agentKey" TEXT NOT NULL,
  "displayName" TEXT NOT NULL,
  "providerKind" TEXT NOT NULL DEFAULT 'rules',
  "modelName" TEXT NOT NULL DEFAULT 'medoro-rules-v1',
  "requiresHumanApproval" BOOLEAN NOT NULL DEFAULT true,
  "enabled" BOOLEAN NOT NULL DEFAULT true,
  "monthlyTokenBudget" INTEGER NOT NULL DEFAULT 250000,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "GcAiAgentConfig_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "GcAiTaskRun" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "agentKey" TEXT NOT NULL,
  "caseId" TEXT,
  "actorUserId" TEXT,
  "providerUsed" TEXT NOT NULL,
  "inputSummary" TEXT NOT NULL,
  "outputJson" JSONB NOT NULL,
  "tokensEstimated" INTEGER NOT NULL DEFAULT 0,
  "status" TEXT NOT NULL DEFAULT 'completed',
  "escalationReason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "GcAiTaskRun_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "GcWorkflowRule" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "triggerEvent" TEXT NOT NULL,
  "actionName" TEXT NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "config" JSONB NOT NULL DEFAULT '{}',
  CONSTRAINT "GcWorkflowRule_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "GcAuditLog" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "actorId" TEXT,
  "actorRole" TEXT,
  "action" TEXT NOT NULL,
  "entity" TEXT NOT NULL,
  "entityId" TEXT,
  "detail" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "GcAuditLog_pkey" PRIMARY KEY ("id")
);

-- Uniques & Indexes
CREATE UNIQUE INDEX "GcTenant_linkedTenantId_key" ON "GcTenant"("linkedTenantId");
CREATE UNIQUE INDEX "GcTenant_slug_key" ON "GcTenant"("slug");
CREATE UNIQUE INDEX "GcUser_tenantId_email_key" ON "GcUser"("tenantId", "email");
CREATE INDEX "GcUser_tenantId_role_active_idx" ON "GcUser"("tenantId", "role", "active");
CREATE UNIQUE INDEX "GcHospital_tenantId_code_key" ON "GcHospital"("tenantId", "code");
CREATE INDEX "GcHospital_tenantId_verificationStatus_city_idx" ON "GcHospital"("tenantId", "verificationStatus", "city");
CREATE INDEX "GcHospitalBranch_tenantId_hospitalId_idx" ON "GcHospitalBranch"("tenantId", "hospitalId");
CREATE INDEX "GcDoctor_tenantId_hospitalId_specialtySlug_idx" ON "GcDoctor"("tenantId", "hospitalId", "specialtySlug");
CREATE UNIQUE INDEX "GcTreatmentPackage_tenantId_hospitalId_slug_key" ON "GcTreatmentPackage"("tenantId", "hospitalId", "slug");
CREATE INDEX "GcTreatmentPackage_tenantId_specialtySlug_active_idx" ON "GcTreatmentPackage"("tenantId", "specialtySlug", "active");
CREATE UNIQUE INDEX "GcPatient_tenantId_patientRef_key" ON "GcPatient"("tenantId", "patientRef");
CREATE INDEX "GcPatient_tenantId_countryCode_email_idx" ON "GcPatient"("tenantId", "countryCode", "email");
CREATE INDEX "GcPatientConsent_tenantId_patientId_purpose_idx" ON "GcPatientConsent"("tenantId", "patientId", "purpose");
CREATE UNIQUE INDEX "GcMedicalCase_tenantId_caseNumber_key" ON "GcMedicalCase"("tenantId", "caseNumber");
CREATE INDEX "GcMedicalCase_tenantId_stage_assignedCoordinatorId_idx" ON "GcMedicalCase"("tenantId", "stage", "assignedCoordinatorId");
CREATE INDEX "GcMedicalCase_tenantId_patientId_idx" ON "GcMedicalCase"("tenantId", "patientId");
CREATE INDEX "GcMedicalDocument_tenantId_caseId_docCategory_idx" ON "GcMedicalDocument"("tenantId", "caseId", "docCategory");
CREATE INDEX "GcHospitalQuotation_tenantId_caseId_hospitalId_idx" ON "GcHospitalQuotation"("tenantId", "caseId", "hospitalId");
CREATE INDEX "GcHospitalQuotation_tenantId_quoteStatus_idx" ON "GcHospitalQuotation"("tenantId", "quoteStatus");
CREATE INDEX "GcProposal_tenantId_caseId_status_idx" ON "GcProposal"("tenantId", "caseId", "status");
CREATE UNIQUE INDEX "GcBooking_tenantId_bookingRef_key" ON "GcBooking"("tenantId", "bookingRef");
CREATE INDEX "GcBooking_tenantId_caseId_idx" ON "GcBooking"("tenantId", "caseId");
CREATE UNIQUE INDEX "GcJourneyStage_tenantId_caseId_stageCode_key" ON "GcJourneyStage"("tenantId", "caseId", "stageCode");
CREATE INDEX "GcJourneyStage_tenantId_status_dueAt_idx" ON "GcJourneyStage"("tenantId", "status", "dueAt");
CREATE UNIQUE INDEX "GcTravelPlan_caseId_key" ON "GcTravelPlan"("caseId");
CREATE INDEX "GcTravelPlan_tenantId_arrivalAt_idx" ON "GcTravelPlan"("tenantId", "arrivalAt");
CREATE UNIQUE INDEX "GcVisaCase_caseId_key" ON "GcVisaCase"("caseId");
CREATE INDEX "GcVisaCase_tenantId_status_idx" ON "GcVisaCase"("tenantId", "status");
CREATE UNIQUE INDEX "GcAgent_tenantId_agentCode_key" ON "GcAgent"("tenantId", "agentCode");
CREATE UNIQUE INDEX "GcAgent_tenantId_referralSlug_key" ON "GcAgent"("tenantId", "referralSlug");
CREATE INDEX "GcAgent_tenantId_countryCode_verificationStatus_idx" ON "GcAgent"("tenantId", "countryCode", "verificationStatus");
CREATE UNIQUE INDEX "GcReferralLead_tenantId_caseId_key" ON "GcReferralLead"("tenantId", "caseId");
CREATE INDEX "GcReferralLead_tenantId_agentId_idx" ON "GcReferralLead"("tenantId", "agentId");
CREATE INDEX "GcCommissionRule_tenantId_agentId_active_idx" ON "GcCommissionRule"("tenantId", "agentId", "active");
CREATE INDEX "GcCommissionLedger_tenantId_agentId_payoutStatus_idx" ON "GcCommissionLedger"("tenantId", "agentId", "payoutStatus");
CREATE UNIQUE INDEX "GcInvoice_tenantId_invoiceNo_key" ON "GcInvoice"("tenantId", "invoiceNo");
CREATE INDEX "GcInvoice_tenantId_caseId_status_idx" ON "GcInvoice"("tenantId", "caseId", "status");
CREATE INDEX "GcPayment_tenantId_invoiceId_idx" ON "GcPayment"("tenantId", "invoiceId");
CREATE INDEX "GcFollowUpPlan_tenantId_patientId_checkInStatus_idx" ON "GcFollowUpPlan"("tenantId", "patientId", "checkInStatus");
CREATE INDEX "GcSupportTicket_tenantId_status_idx" ON "GcSupportTicket"("tenantId", "status");
CREATE UNIQUE INDEX "GcCampaign_tenantId_utmCampaign_key" ON "GcCampaign"("tenantId", "utmCampaign");
CREATE INDEX "GcCampaign_tenantId_countryCode_idx" ON "GcCampaign"("tenantId", "countryCode");
CREATE INDEX "GcMessage_tenantId_caseId_sentAt_idx" ON "GcMessage"("tenantId", "caseId", "sentAt");
CREATE UNIQUE INDEX "GcAiAgentConfig_tenantId_agentKey_key" ON "GcAiAgentConfig"("tenantId", "agentKey");
CREATE INDEX "GcAiTaskRun_tenantId_agentKey_createdAt_idx" ON "GcAiTaskRun"("tenantId", "agentKey", "createdAt");
CREATE INDEX "GcWorkflowRule_tenantId_triggerEvent_active_idx" ON "GcWorkflowRule"("tenantId", "triggerEvent", "active");
CREATE INDEX "GcAuditLog_tenantId_entity_createdAt_idx" ON "GcAuditLog"("tenantId", "entity", "createdAt");

-- Foreign Keys
ALTER TABLE "GcUser" ADD CONSTRAINT "GcUser_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "GcTenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GcHospital" ADD CONSTRAINT "GcHospital_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "GcTenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GcHospitalBranch" ADD CONSTRAINT "GcHospitalBranch_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "GcHospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GcDoctor" ADD CONSTRAINT "GcDoctor_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "GcHospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GcTreatmentPackage" ADD CONSTRAINT "GcTreatmentPackage_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "GcHospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GcPatient" ADD CONSTRAINT "GcPatient_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "GcTenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GcPatientConsent" ADD CONSTRAINT "GcPatientConsent_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "GcTenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GcPatientConsent" ADD CONSTRAINT "GcPatientConsent_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "GcPatient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GcMedicalCase" ADD CONSTRAINT "GcMedicalCase_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "GcTenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GcMedicalCase" ADD CONSTRAINT "GcMedicalCase_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "GcPatient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GcMedicalDocument" ADD CONSTRAINT "GcMedicalDocument_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "GcTenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GcMedicalDocument" ADD CONSTRAINT "GcMedicalDocument_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "GcMedicalCase"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GcHospitalQuotation" ADD CONSTRAINT "GcHospitalQuotation_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "GcTenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GcHospitalQuotation" ADD CONSTRAINT "GcHospitalQuotation_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "GcMedicalCase"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GcHospitalQuotation" ADD CONSTRAINT "GcHospitalQuotation_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "GcHospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GcProposal" ADD CONSTRAINT "GcProposal_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "GcTenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GcProposal" ADD CONSTRAINT "GcProposal_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "GcMedicalCase"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GcBooking" ADD CONSTRAINT "GcBooking_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "GcTenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GcBooking" ADD CONSTRAINT "GcBooking_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "GcMedicalCase"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GcJourneyStage" ADD CONSTRAINT "GcJourneyStage_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "GcTenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GcJourneyStage" ADD CONSTRAINT "GcJourneyStage_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "GcMedicalCase"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GcTravelPlan" ADD CONSTRAINT "GcTravelPlan_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "GcTenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GcTravelPlan" ADD CONSTRAINT "GcTravelPlan_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "GcMedicalCase"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GcVisaCase" ADD CONSTRAINT "GcVisaCase_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "GcTenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GcVisaCase" ADD CONSTRAINT "GcVisaCase_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "GcMedicalCase"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GcAgent" ADD CONSTRAINT "GcAgent_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "GcTenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GcReferralLead" ADD CONSTRAINT "GcReferralLead_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "GcTenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GcReferralLead" ADD CONSTRAINT "GcReferralLead_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "GcAgent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GcReferralLead" ADD CONSTRAINT "GcReferralLead_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "GcMedicalCase"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GcCommissionRule" ADD CONSTRAINT "GcCommissionRule_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "GcTenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GcCommissionRule" ADD CONSTRAINT "GcCommissionRule_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "GcAgent"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "GcCommissionLedger" ADD CONSTRAINT "GcCommissionLedger_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "GcTenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GcCommissionLedger" ADD CONSTRAINT "GcCommissionLedger_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "GcAgent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GcInvoice" ADD CONSTRAINT "GcInvoice_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "GcTenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GcInvoice" ADD CONSTRAINT "GcInvoice_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "GcMedicalCase"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GcPayment" ADD CONSTRAINT "GcPayment_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "GcTenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GcPayment" ADD CONSTRAINT "GcPayment_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "GcInvoice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GcFollowUpPlan" ADD CONSTRAINT "GcFollowUpPlan_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "GcTenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GcFollowUpPlan" ADD CONSTRAINT "GcFollowUpPlan_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "GcMedicalCase"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GcFollowUpPlan" ADD CONSTRAINT "GcFollowUpPlan_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "GcPatient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GcSupportTicket" ADD CONSTRAINT "GcSupportTicket_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "GcTenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GcSupportTicket" ADD CONSTRAINT "GcSupportTicket_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "GcPatient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GcCampaign" ADD CONSTRAINT "GcCampaign_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "GcTenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GcMessage" ADD CONSTRAINT "GcMessage_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "GcTenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GcMessage" ADD CONSTRAINT "GcMessage_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "GcMedicalCase"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GcAiAgentConfig" ADD CONSTRAINT "GcAiAgentConfig_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "GcTenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GcAiTaskRun" ADD CONSTRAINT "GcAiTaskRun_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "GcTenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GcWorkflowRule" ADD CONSTRAINT "GcWorkflowRule_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "GcTenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GcAuditLog" ADD CONSTRAINT "GcAuditLog_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "GcTenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
