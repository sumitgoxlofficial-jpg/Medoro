import { describe, expect, it } from "vitest";
import { executeGlobalCareAiAgent } from "./ai-orchestrator";
import { calculateTreatmentAndTripEstimate, renderEstimatePdf } from "./estimator";
import { evaluateAgentCommission, calculateRevenueScenario } from "./finance";
import { recommendVerifiedHospitals } from "./matching";
import {
  createAndAcceptProposal,
  createSeededGlobalCareStore,
  distributeCaseToHospital,
  getTenantDashboardBundle,
  recordInvoiceCollectionAndEvaluateCommission,
  submitHospitalQuotation,
  submitPatientEnquiryCase,
  uploadCaseDocumentWithOcr,
  verifyHospitalPartner,
} from "./store";
import { GcCrossTenantError, GcForbiddenError, signDocumentAccess, verifyDocumentAccess, type GcSessionContext } from "./tenant-guard";

const OPERATOR_CTX: GcSessionContext = {
  userId: "usr-medoro-ops",
  tenantId: "tenant-medoro-direct",
  tenantSlug: "medoro-direct",
  role: "OPS_MANAGER",
  name: "Ananya Verma",
  email: "ops@globalcare.medoro.in",
};

const FINANCE_CTX: GcSessionContext = {
  userId: "usr-medoro-fin",
  tenantId: "tenant-medoro-direct",
  tenantSlug: "medoro-direct",
  role: "FINANCE_MANAGER",
  name: "Rohan Mehta",
  email: "fin@globalcare.medoro.in",
};

const HOSPITAL_DEL_CTX: GcSessionContext = {
  userId: "usr-hosp-del01",
  tenantId: "tenant-medoro-direct",
  tenantSlug: "medoro-direct",
  role: "CLINICAL_REVIEWER",
  name: "Dr. R. Subramanian",
  email: "intl@indraprastha.example.org",
  hospitalId: "hosp-indraprastha-heart",
};

const TENANT_B_CTX: GcSessionContext = {
  userId: "usr-novamed-ops",
  tenantId: "tenant-novamed-saas",
  tenantSlug: "novamed-saas",
  role: "ORG_ADMIN",
  name: "Sara K.",
  email: "ops@novamed.example.org",
};

describe("MEDORO GlobalCare AI — End-to-End Business & Isolation Scenarios", () => {
  it("Scenario 1: Guest cost estimator calculates transparent medical/travel split, exports PDF & excludes unverified hospitals", async () => {
    const store = createSeededGlobalCareStore();

    const est = calculateTreatmentAndTripEstimate({
      countryCode: "BD",
      specialtySlug: "cardiac",
      procedureName: "Coronary Artery Bypass (CABG)",
      city: "New Delhi",
      budgetTier: "standard",
      attendants: 1,
      currency: "USD",
      contingencyPercent: 10,
    });

    const estAngio = calculateTreatmentAndTripEstimate({
      countryCode: "BD",
      specialtySlug: "cardiac",
      procedureName: "Angioplasty",
      city: "New Delhi",
      budgetTier: "standard",
      attendants: 1,
      includeFlights: false,
      currency: "INR",
      contingencyPercent: 0,
    });

    expect(est.medicalSubtotalTarget[0]).toBeGreaterThan(0);
    expect(est.nonMedicalSubtotalTarget[0]).toBeGreaterThan(0);
    expect(est.totalTarget[0]).toBeGreaterThan(est.medicalSubtotalTarget[0]);
    expect(est.currency.isLiveFeed).toBe(false);
    // Procedure scaling & excluding flights dynamically lowers INR medical + non-medical costs
    expect(estAngio.medicalSubtotalInr[0]).toBeLessThan(est.medicalSubtotalInr[0]);
    expect(estAngio.lines.find((l) => l.key === "flights")?.lowInr).toBe(0);
    expect(estAngio.lines.find((l) => l.key === "contingency")?.lowInr).toBe(0);

    const pdfBytes = await renderEstimatePdf(est);
    expect(pdfBytes.byteLength).toBeGreaterThan(800);
    // Valid PDF header %PDF-
    expect(Buffer.from(pdfBytes.slice(0, 5)).toString("ascii")).toBe("%PDF-");

    // Unverified hospital must NEVER appear in public patient discovery matches
    const recs = recommendVerifiedHospitals(
      store.hospitals.filter((h) => h.tenantId === "tenant-medoro-direct"),
      { specialtySlug: "cardiac", preferredCity: "Gurugram" },
    );
    expect(recs.some((r) => r.hospital.id === "hosp-pending-unverified")).toBe(false);
    expect(recs.every((r) => r.hospital.verificationStatus === "verified")).toBe(true);
  });

  it("Scenario 2 & 3: Patient enquiry -> consent gating -> hospital verification -> quotation -> booking & signed doc access", async () => {
    const store = createSeededGlobalCareStore();

    // Submit enquiry WITHOUT hospitalShareConsent
    const noConsent = await submitPatientEnquiryCase(
      {
        tenantId: "tenant-medoro-direct",
        fullName: "John Doe",
        email: "john.doe@example.org",
        countryCode: "KE",
        specialtySlug: "orthopaedics",
        procedureRequested: "Total Knee Replacement",
        hospitalShareConsent: false,
      },
      store,
    );

    expect(() =>
      distributeCaseToHospital(
        OPERATOR_CTX,
        { caseId: noConsent.medicalCase.id, hospitalId: "hosp-chennai-quaternary" },
        store,
      ),
    ).toThrow(GcForbiddenError);

    // Submit enquiry WITH explicit consent
    const withConsent = await submitPatientEnquiryCase(
      {
        tenantId: "tenant-medoro-direct",
        fullName: "Mary Wanjiku",
        email: "mary@example.org",
        countryCode: "KE",
        specialtySlug: "cardiac",
        procedureRequested: "CABG Consultation",
        hospitalShareConsent: true,
        clinicalHistory: "EF 45% on Echo",
      },
      store,
    );

    const { document } = await uploadCaseDocumentWithOcr(
      OPERATOR_CTX,
      {
        caseId: withConsent.medicalCase.id,
        fileName: "Kenyan_Echo_Scan.pdf",
        mimeType: "application/pdf",
        bytesSize: 210000,
        rawText: "Echocardiogram EF 45%",
      },
      store,
    );
    expect(document.aiExtractedFlag).toBe(true);
    expect(document.verifiedByClinician).toBe(false);

    // Unverified hospital distribution must fail until accreditation ref provided & approved
    expect(() =>
      distributeCaseToHospital(
        OPERATOR_CTX,
        { caseId: withConsent.medicalCase.id, hospitalId: "hosp-pending-unverified" },
        store,
      ),
    ).toThrow(/unverified hospital/i);

    verifyHospitalPartner(
      OPERATOR_CTX,
      {
        hospitalId: "hosp-pending-unverified",
        nextStatus: "verified",
        accreditationBody: "NABH",
        accreditationRef: "NABH-H-2026-VER04",
      },
      store,
    );

    // Distribute to verified Delhi Heart hospital
    distributeCaseToHospital(
      OPERATOR_CTX,
      { caseId: withConsent.medicalCase.id, hospitalId: "hosp-indraprastha-heart" },
      store,
    );

    // Unassigned hospital attempt rejected
    await expect(
      submitHospitalQuotation(
        HOSPITAL_DEL_CTX,
        {
          caseId: noConsent.medicalCase.id,
          hospitalId: "hosp-indraprastha-heart",
          doctorName: "Dr. R. Subramanian",
          procedureName: "Knee",
          roomCategory: "Private",
          currency: "USD",
          consultationMinor: 10000,
          investigationsMinor: 20000,
          procedureMinor: 300000,
          roomIcuMinor: 50000,
          medicinesConsumablesMinor: 25000,
          otherChargesMinor: 0,
          expectedStayDays: 5,
          expectedRecoveryDays: 10,
          inclusions: ["OT"],
          exclusions: ["ICU ext"],
          priceNature: "provisional_estimate",
          authorizedBy: "Dr. R. Subramanian",
        },
        store,
      ),
    ).rejects.toThrow(/not authorized\/assigned/i);

    // Authorized hospital submits quote
    const quote = await submitHospitalQuotation(
      HOSPITAL_DEL_CTX,
      {
        caseId: withConsent.medicalCase.id,
        hospitalId: "hosp-indraprastha-heart",
        doctorName: "Dr. R. Subramanian",
        procedureName: "CABG Package",
        roomCategory: "Private Deluxe",
        currency: "USD",
        consultationMinor: 12000,
        investigationsMinor: 40000,
        procedureMinor: 420000,
        roomIcuMinor: 90000,
        medicinesConsumablesMinor: 60000,
        otherChargesMinor: 10000,
        expectedStayDays: 7,
        expectedRecoveryDays: 14,
        inclusions: ["OT", "ICU"],
        exclusions: ["Extended ICU"],
        priceNature: "provisional_estimate",
        authorizedBy: "Dr. R. Subramanian",
      },
      store,
    );

    const accepted = createAndAcceptProposal(
      OPERATOR_CTX,
      {
        caseId: withConsent.medicalCase.id,
        quotationIds: [quote.id],
        acceptedQuoteId: quote.id,
        operatorNotes: "Patient selected Delhi Heart centre.",
        financeModel: "hospital_direct",
      },
      store,
    );
    expect(accepted.proposal.status).toBe("accepted");
    expect(accepted.invoice.financeModel).toBe("hospital_direct");
    expect(accepted.followUp.checkInStatus).toBe("scheduled");

    // Verify signed URL helper validates tenant + docId
    const sigToken = signDocumentAccess("tenant-medoro-direct", document.id, 300);
    const [exp, sig] = sigToken.split(".");
    expect(verifyDocumentAccess("tenant-medoro-direct", document.id, exp, sig)).toBe(true);
    expect(verifyDocumentAccess("tenant-novamed-saas", document.id, exp, sig)).toBe(false);
  });

  it("Scenario 4: Agent commission eligibility blocks unsigned/unpaid/refunded invoices and calculates Model A accurately", () => {
    // Unsigned agreement agent -> ineligible
    const pendingRes = evaluateAgentCommission({
      agentId: "agent-lagos-pending",
      agentVerified: false,
      agreementSigned: false,
      coordinationFeeMinor: 50000,
      hospitalTreatmentMinor: 500000,
      collectedMinor: 50000,
      totalInvoiceMinor: 50000,
      financeModel: "hospital_direct",
      rateBps: 1500,
    });
    expect(pendingRes.eligible).toBe(false);
    expect(pendingRes.commissionMinor).toBe(0);

    // Verified agent + signed agreement + full Model A collection -> 15% of $450 coordination fee = $67.50
    const eligibleRes = evaluateAgentCommission({
      agentId: "agent-dhaka-medconnect",
      agentVerified: true,
      agreementSigned: true,
      coordinationFeeMinor: 45000,
      hospitalTreatmentMinor: 610000,
      collectedMinor: 71100,
      totalInvoiceMinor: 71100,
      financeModel: "hospital_direct",
      rateBps: 1500,
    });
    expect(eligibleRes.eligible).toBe(true);
    expect(eligibleRes.commissionMinor).toBe(6750);

    // Full refund reverses eligibility
    const refundedRes = evaluateAgentCommission({
      agentId: "agent-dhaka-medconnect",
      agentVerified: true,
      agreementSigned: true,
      coordinationFeeMinor: 45000,
      hospitalTreatmentMinor: 610000,
      collectedMinor: 71100,
      refundedMinor: 71100,
      totalInvoiceMinor: 71100,
      financeModel: "hospital_direct",
      rateBps: 1500,
    });
    expect(refundedRes.eligible).toBe(false);
    expect(refundedRes.payoutStatus).toBe("reversed_refund");

    // Payment ledger mutation rejects non-finance role cleanly
    const store = createSeededGlobalCareStore();
    expect(() =>
      recordInvoiceCollectionAndEvaluateCommission(
        HOSPITAL_DEL_CTX,
        { invoiceId: "inv-gc-1001", collectedDeltaMinor: 1000 },
        store,
      ),
    ).toThrow(GcForbiddenError);

    const collected = recordInvoiceCollectionAndEvaluateCommission(
      FINANCE_CTX,
      { invoiceId: "inv-gc-1001", collectedDeltaMinor: 0, agentId: "agent-dhaka-medconnect" },
      store,
    );
    expect(collected.commission?.eligible).toBe(true);
  });

  it("Scenario 5: Two SaaS tenants are strictly isolated and cross-tenant writes fail 403", () => {
    const store = createSeededGlobalCareStore();

    const bundleA = getTenantDashboardBundle(OPERATOR_CTX, store);
    const bundleB = getTenantDashboardBundle(TENANT_B_CTX, store);

    expect(bundleA.cases.every((c) => c.tenantId === "tenant-medoro-direct")).toBe(true);
    expect(bundleB.cases.every((c) => c.tenantId === "tenant-novamed-saas")).toBe(true);
    expect(bundleA.cases.some((c) => c.id === "case-novamed-01")).toBe(false);

    // Tenant A operator trying to distribute Tenant B case fails with GcCrossTenantError
    expect(() =>
      distributeCaseToHospital(
        OPERATOR_CTX,
        { caseId: "case-novamed-01", hospitalId: "hosp-indraprastha-heart" },
        store,
      ),
    ).toThrow(GcCrossTenantError);
  });

  it("Scenario 6: AI agents stay bounded, never diagnose, escalate clinical risk & revenue modeler stays transparent", async () => {
    const clinicalEscalation = await executeGlobalCareAiAgent({
      agentKey: "follow_up",
      tenantId: "tenant-medoro-direct",
      payload: {
        painScore: 8,
        fever: true,
        notes: "Patient reports chest pain and fever after surgery",
      },
    });
    expect(clinicalEscalation.status).toBe("escalated_human");
    expect(clinicalEscalation.requiresHumanReview).toBe(true);
    expect(clinicalEscalation.output.clinicalEscalationTriggered).toBe(true);

    const scenario = calculateRevenueScenario({
      monthlyQualifiedEnquiries: 100,
      conversionRatePct: 10,
      assumedAvgHospitalBillUsd: 5000,
      assumedCoordinationMarginPct: 10,
      assumedAgentSharePct: 15,
      assumedPaidAcquisitionCacUsd: 150,
      saasTenantsActive: 5,
      avgSaasMrrUsd: 500,
    });
    expect(scenario.projectedMonthlyBookings).toBe(10);
    expect(scenario.disclaimer).toContain("undisclosed");
  });
});
