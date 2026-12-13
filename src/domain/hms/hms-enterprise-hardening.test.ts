import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { HMS_ROLE_OPTIONS, isPasswordLoginRole } from "@/domain/identity/contracts";
import { hospitalRolePermissions } from "@/domain/identity/service";
import { toHmsCtx, authorizeHms } from "./context";
import { evaluateHospitalAbac, HMS_ROLE_DEFAULTS, HmsForbiddenError, resolveHmsPerms } from "./permissions";
import { isCriticalVitals } from "./ipd/service";
import { computeSyncPayloadSha256 } from "./sync/service";
import { checkoutSignatureOk, webhookSignatureOk } from "@/domain/system/razorpay";
import { evaluateBeneficiaryEligibility } from "./billing/service";

describe("Medoro HMS Enterprise Security, RBAC & Clinical Invariants", () => {
  it("classifies password + 2FA vs employee PIN roles across all 16 HMS roles", () => {
    expect(isPasswordLoginRole("Owner")).toBe(true);
    expect(isPasswordLoginRole("Manager")).toBe(true);
    expect(isPasswordLoginRole("MedicalSuperintendent")).toBe(true);
    expect(isPasswordLoginRole("HospitalAdmin")).toBe(true);

    for (const role of [
      "Doctor",
      "Nurse",
      "Receptionist",
      "Radiologist",
      "BloodBankOfficer",
      "BillingClerk",
      "LabTechnician",
      "Pathologist",
      "MedicalRecordsOfficer",
      "Pharmacist",
      "PharmacyManager",
      "PharmacyBillingOperator",
      "PharmacyHelpdesk",
    ]) {
      expect(isPasswordLoginRole(role)).toBe(false);
    }

    expect(HMS_ROLE_OPTIONS).toHaveLength(15);
    expect(Object.keys(HMS_ROLE_DEFAULTS)).toHaveLength(16);
  });

  it("bridges Pharmacist and executive HMS roles to required Medoro core permissions", () => {
    const pharmaPerms = hospitalRolePermissions("Pharmacist");
    expect(pharmaPerms).toContain("sale");
    expect(pharmaPerms).toContain("hms.pharmacy.dispense");

    const msPerms = hospitalRolePermissions("MedicalSuperintendent");
    expect(msPerms).toContain("users");
    expect(msPerms).toContain("reports");
    expect(msPerms).toContain("hms.command.view");
  });

  it("grants workspace access to ancillary specialists lacking hms.doctor.view", () => {
    for (const role of ["Radiologist", "BloodBankOfficer", "BillingClerk", "LabTechnician", "Pathologist"]) {
      const ctx = toHmsCtx({
        tenantId: "t-1",
        tenantName: "Apex Hospital",
        userId: `u-${role}`,
        userName: role,
        realRole: role,
        role,
        perms: hospitalRolePermissions(role),
        branchIds: [],
        readOnly: false,
      } as never);

      expect(ctx.hmsPerms.size).toBeGreaterThan(0);
      expect(ctx.hmsPerms.has("hms.doctor.view")).toBe(false);
    }
  });

  it("honors custom DB role hms.* permissions alongside grants and revokes", () => {
    const perms = resolveHmsPerms({
      realRole: "ICUCoordinator",
      role: "ICUCoordinator",
      rawPerms: ["hms.ipd.view", "hms.nursing.write"],
      grants: ["hms.billing.view"],
      revokes: ["hms.nursing.write"],
    });
    expect(perms.has("hms.ipd.view")).toBe(true);
    expect(perms.has("hms.billing.view")).toBe(true);
    expect(perms.has("hms.nursing.write")).toBe(false);
  });

  it("enforces read-only support mode on write operations", () => {
    const roCtx = toHmsCtx({
      tenantId: "t-1",
      tenantName: "Apex Hospital",
      userId: "u-ro",
      userName: "Support",
      realRole: "Owner",
      role: "Owner",
      perms: hospitalRolePermissions("Owner"),
      branchIds: [],
      readOnly: true,
    } as never);

    expect(() => authorizeHms(roCtx, "hms.org.manage")).not.toThrow();
    expect(() => authorizeHms(roCtx, "hms.org.manage", { write: true })).toThrow(HmsForbiddenError);
  });

  it("enforces cross-hospital & cross-department ABAC boundaries unless emergency break-glass is active", () => {
    const accesses = [
      { hospitalId: "hosp-a", scopeType: "department", departmentIds: ["dept-cardio"], canBreakGlass: false, active: true },
    ];

    expect(evaluateHospitalAbac({ isOrgAdmin: false, hospitalId: "hosp-a", departmentId: "dept-cardio", accesses }).allowed).toBe(true);
    expect(evaluateHospitalAbac({ isOrgAdmin: false, hospitalId: "hosp-a", departmentId: "dept-ortho", accesses }).allowed).toBe(false);
    expect(evaluateHospitalAbac({ isOrgAdmin: false, hospitalId: "hosp-b", departmentId: "dept-cardio", accesses }).allowed).toBe(false);
    expect(
      evaluateHospitalAbac({
        isOrgAdmin: false,
        hospitalId: "hosp-b",
        departmentId: "dept-er",
        accesses,
        activeBreakGlassId: "bg-emergency-1",
      }),
    ).toEqual({ allowed: true, via: "break_glass", breakGlassId: "bg-emergency-1" });
  });

  it("verifies Razorpay checkout and webhook HMAC-SHA256 signatures strictly", () => {
    const secret = "test_rzp_secret_123";
    const orderId = "order_9A33XWu170gUtm";
    const paymentId = "pay_29QQoUBi66xm2f";
    const validSig = createHmac("sha256", secret).update(`${orderId}|${paymentId}`).digest("hex");

    expect(checkoutSignatureOk(orderId, paymentId, validSig, secret)).toBe(true);
    expect(checkoutSignatureOk(orderId, paymentId, validSig.replace(/^./, validSig[0] === "a" ? "b" : "a"), secret)).toBe(false);

    const payload = JSON.stringify({ event: "payment.captured", payload: { payment: { entity: { id: paymentId, order_id: orderId } } } });
    const whSig = createHmac("sha256", secret).update(payload).digest("hex");
    expect(webhookSignatureOk(payload, whSig, secret)).toBe(true);
    expect(webhookSignatureOk(payload, "deadbeef", secret)).toBe(false);
  });

  it("flags critical inpatient vitals thresholds & beneficiary co-pay splits accurately", () => {
    expect(isCriticalVitals({ vitalsSpo2: 88, vitalsBpSystolic: 120, vitalsPulse: 78 })).toBe(true);
    expect(isCriticalVitals({ vitalsSpo2: 98, vitalsBpSystolic: 122, vitalsPulse: 74, vitalsTempC: 37 })).toBe(false);

    const cover = evaluateBeneficiaryEligibility({
      rule: {
        employmentTypes: ["active_employee", "retired"],
        retiredEligible: true,
        spouseEligible: true,
        childMaxAgeYears: 25,
        annualLimitPaise: 500_000_00n,
        coPayPct: 10,
        opdCovered: true,
        ipdCovered: true,
        active: true,
      },
      member: {
        employmentStatus: "retired",
        relationship: "self",
        dob: null,
        annualUsedPaise: 0n,
        eligibilityStatus: "eligible",
        validUntil: null,
      },
      billingType: "ipd",
      netAmountPaise: 100_000_00n,
    });

    expect(cover.eligible).toBe(true);
    if (cover.eligible) {
      expect(cover.patientSharePaise).toBe(10_000_00n);
      expect(cover.corporateSharePaise).toBe(90_000_00n);
    }
  });

  it("computes deterministic SHA-256 digests for hybrid sync record payloads", () => {
    const records = [{ entity: "HospitalBed", recordId: "bed-1", op: "update", payload: { status: "available" } }];
    const hash1 = computeSyncPayloadSha256(records);
    const hash2 = computeSyncPayloadSha256(records);
    expect(hash1).toHaveLength(64);
    expect(hash1).toBe(hash2);
  });
});
