import { describe, expect, it } from "vitest";
import { evaluateHospitalAbac, resolveHmsPerms } from "./permissions";
import { formatUhid, fullNameOf, scoreDuplicateCandidates } from "./patient/service";
import { bootstrapOrgSchema, breakGlassRequestSchema } from "./org/contracts";
import { registerPatientSchema } from "./patient/contracts";
import { upsertDoctorScheduleSchema } from "./doctor/contracts";

describe("Medoro HMS Phase 1 & 2 unit rules", () => {
  it("resolves RBAC permissions with grants and revokes", () => {
    const docPerms = resolveHmsPerms({
      realRole: "Doctor",
      role: "Doctor",
      rawPerms: [],
      grants: ["hms.audit.view"],
      revokes: ["hms.ehr.sign"],
    });
    expect(docPerms.has("hms.patient.view")).toBe(true);
    expect(docPerms.has("hms.audit.view")).toBe(true);
    expect(docPerms.has("hms.ehr.sign")).toBe(false);

    const ownerPerms = resolveHmsPerms({
      realRole: "Owner",
      role: "Owner",
      rawPerms: ["sale", "users"],
    });
    expect(ownerPerms.has("hms.org.manage")).toBe(true);
    expect(ownerPerms.has("hms.patient.merge")).toBe(true);
  });

  it("evaluates ABAC hospital/department scoping and break-glass override", () => {
    const accesses = [
      { hospitalId: "hosp-1", scopeType: "department", departmentIds: ["dept-cardio"], canBreakGlass: true, active: true },
    ];

    expect(
      evaluateHospitalAbac({ isOrgAdmin: false, hospitalId: "hosp-1", departmentId: "dept-cardio", accesses }),
    ).toEqual({ allowed: true, via: "department_scope" });

    expect(
      evaluateHospitalAbac({ isOrgAdmin: false, hospitalId: "hosp-1", departmentId: "dept-ortho", accesses }).allowed,
    ).toBe(false);

    expect(
      evaluateHospitalAbac({
        isOrgAdmin: false,
        hospitalId: "hosp-2",
        departmentId: "dept-icu",
        accesses,
        activeBreakGlassId: "bg-123",
      }),
    ).toEqual({ allowed: true, via: "break_glass", breakGlassId: "bg-123" });
  });

  it("formats UHID and detects duplicate patients with weighted scoring", () => {
    expect(formatUhid("bgh", 2026, 42)).toBe("BGH-2026-000042");
    expect(fullNameOf("Aarav", "Kumar", "Sharma")).toBe("Aarav Kumar Sharma");

    const matches = scoreDuplicateCandidates(
      {
        fullName: "Aarav Sharma",
        phone: "+91 98765-43210",
        dob: "1990-05-14",
        aadhaarLast4: "4321",
      },
      [
        {
          id: "p1",
          uhid: "BGH-2026-000001",
          fullName: "Aarav Sharma",
          phone: "9876543210",
          dob: new Date("1990-05-14T00:00:00.000Z"),
          gender: "male",
          abhaNumber: null,
          employeeHealthId: null,
          aadhaarLast4: "4321",
        },
        {
          id: "p2",
          uhid: "BGH-2026-000002",
          fullName: "Riya Verma",
          phone: "9999988888",
          dob: new Date("1995-01-01T00:00:00.000Z"),
          gender: "female",
          abhaNumber: null,
          employeeHealthId: null,
          aadhaarLast4: "9999",
        },
      ],
    );

    expect(matches).toHaveLength(1);
    expect(matches[0].patientId).toBe("p1");
    expect(matches[0].score).toBe(100);
    expect(matches[0].reasons.length).toBeGreaterThanOrEqual(3);
  });

  it("validates Zod contracts cleanly", () => {
    const org = bootstrapOrgSchema.parse({
      orgCode: "sail_ref",
      orgName: "Reference Industrial Hospital",
      orgType: "industrial",
      firstHospital: { code: "main", name: "Main Campus", bedCapacity: 1000 },
    });
    expect(org.orgCode).toBe("SAIL_REF");
    expect(org.firstHospital.code).toBe("MAIN");

    expect(() =>
      breakGlassRequestSchema.parse({
        hospitalId: "h1",
        patientId: "p1",
        reason: "short",
        emergencyContext: "ICU",
      }),
    ).toThrow();

    expect(() =>
      upsertDoctorScheduleSchema.parse({
        doctorId: "d1",
        hospitalId: "h1",
        departmentId: "dept1",
        dayOfWeek: 1,
        startTime: "14:00",
        endTime: "10:00",
      }),
    ).toThrow();

    const pat = registerPatientSchema.parse({
      hospitalId: "h1",
      firstName: "Meera",
      phone: "09876543210",
    });
    expect(pat.phone).toBe("9876543210");
  });
});
