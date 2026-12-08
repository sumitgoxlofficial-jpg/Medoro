import { beforeAll, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { toHmsCtx, type HmsCtx } from "@/domain/hms/context";
import { bootstrapHospitalOrg } from "@/domain/hms/org/service";
import { registerPatient } from "@/domain/hms/patient/service";
import { createClinicalDoctor, updateClinicalDoctor, upsertDoctorSchedule } from "@/domain/hms/doctor/service";
import { bookAppointment, checkInAppointment } from "@/domain/hms/opd/service";
import { collectBloodUnit } from "@/domain/hms/clinical-ops/service";
import { DEDICATED_DASHBOARD_ROLES, getRoleDashboard, type RoleDashboard } from "@/domain/hms/command/role-dashboard";
import { HmsForbiddenError } from "@/domain/hms/permissions";
import { createPharmacy } from "@/domain/identity/service";
import { todayISO } from "@/lib/dates";
import { ctxFor, KEY, makePharmacy, resetDb } from "./helpers";

const tile = (d: RoleDashboard | null, label: string) => d?.tiles.find((t) => t.label === label)?.value;

describe("HMS role dashboards (real data, scoped, role-specific)", () => {
  let owner: HmsCtx;
  let base: Awaited<ReturnType<typeof ctxFor>>;
  let hospitalId: string;
  const as = (role: string, over: Partial<HmsCtx> = {}) => toHmsCtx({ ...base, role, realRole: role, perms: [] } as never) && ({ ...toHmsCtx({ ...base, role, realRole: role, perms: [] } as never), ...over });

  beforeAll(async () => {
    await resetDb();
    await makePharmacy();
    base = await ctxFor("Owner");
    owner = toHmsCtx(base);
    const { hospital } = await bootstrapHospitalOrg(owner, { orgCode: "DSH", orgName: "Dash Hospital", firstHospital: { code: "MAIN", name: "Main", bedCapacity: 50 } });
    hospitalId = hospital.id;
    const dept = await db.hospitalDepartment.findFirstOrThrow({ where: { hospitalId, code: "GEN-MED" } });
    // Doctor profile linked to the signed-in user, so "my" views resolve.
    const doc = await createClinicalDoctor(owner, {
      primaryHospitalId: hospitalId, departmentId: dept.id, fullName: "Dr. Rohan Mehta", qualification: "MBBS, MD",
      specialization: "General Medicine", registrationNo: "REG-DASH-1", consultationFeeRupees: 300, userId: base.userId,
    });
    const today = todayISO();
    await upsertDoctorSchedule(owner, { doctorId: doc.id, hospitalId, departmentId: dept.id, dayOfWeek: new Date(`${today}T00:00:00.000Z`).getUTCDay(), startTime: "09:00", endTime: "12:00", roomNo: "R1", slotMinutes: 15 });
    const pat = await registerPatient(owner, { hospitalId, firstName: "Kavita", lastName: "Das", phone: "9811122233", gender: "female" });
    const { appointment } = await bookAppointment(owner, { hospitalId, departmentId: dept.id, doctorId: doc.id, patientId: pat.id, appointmentDate: today, slotStartTime: "09:00", slotEndTime: "09:15", bookingSource: "walk_in", chiefComplaint: "Fever" });
    await checkInAppointment(owner, appointment.id, hospitalId);
    await collectBloodUnit(owner, { hospitalId, bloodGroup: "O+", component: "prbc" });
  });

  it("returns null for organisation-level roles so they keep the full overview", async () => {
    expect(await getRoleDashboard(owner)).toBeNull();
    expect(await getRoleDashboard(as("HospitalAdmin"))).toBeNull();
    expect(await getRoleDashboard(as("MedicalSuperintendent"))).toBeNull();
  });

  it("denies a context with no HMS permissions", async () => {
    await expect(getRoleDashboard({ ...as("Doctor"), hmsPerms: new Set() })).rejects.toBeInstanceOf(HmsForbiddenError);
  });

  it("gives every dedicated role its own, differently-titled dashboard", async () => {
    const titles = new Set<string>();
    for (const role of DEDICATED_DASHBOARD_ROLES) {
      const d = await getRoleDashboard(as(role));
      expect(d, role).not.toBeNull();
      expect(d!.tiles.length, role).toBeGreaterThan(0);
      expect(d!.actions.length, role).toBeGreaterThan(0);
      titles.add(`${d!.title}|${d!.tiles.map((t) => t.label).join(",")}`);
    }
    // LabTechnician and Pathologist intentionally share the lab tile set but differ in title, so all 10 are distinct.
    expect(titles.size).toBe(DEDICATED_DASHBOARD_ROLES.length);
  });

  it("doctor sees only their own appointment and waiting patient, linked by profile", async () => {
    const d = await getRoleDashboard(as("Doctor"));
    expect(d!.notice).toBeUndefined();
    expect(d!.title).toContain("Rohan Mehta");
    expect(tile(d, "My appointments today")).toBe(1);
    expect(tile(d, "Patients waiting")).toBe(1);
    expect(d!.lists[0]!.rows[0]!.primary).toContain("Kavita Das");
  });

  it("a doctor login with no linked profile gets an explicit notice and an empty personal queue, not someone else's", async () => {
    const d = await getRoleDashboard(as("Doctor", { userId: "00000000-0000-4000-8000-000000000000" }));
    expect(d!.notice).toMatch(/not linked to a doctor profile/i);
    expect(tile(d, "My appointments today")).toBe(0);
  });

  it("updateClinicalDoctor links a login account (tenant-checked, one login per doctor) and can unlink it", async () => {
    const dept = await db.hospitalDepartment.findFirstOrThrow({ where: { hospitalId, code: "GEN-MED" } });
    const role = await db.role.findFirstOrThrow({ where: { tenantId: base.tenantId, name: "Owner" } });
    const login = await db.user.create({ data: { tenantId: base.tenantId, name: "Dr Link Me", email: "linkme@dash.in", roleId: role.id } });
    const doc = await createClinicalDoctor(owner, {
      primaryHospitalId: hospitalId, departmentId: dept.id, fullName: "Dr. Link Target", qualification: "MBBS",
      specialization: "ENT", registrationNo: "REG-DASH-LINK",
    });
    expect(doc.userId).toBeNull();
    const linked = await updateClinicalDoctor(owner, doc.id, { version: doc.version, userId: login.id });
    expect(linked.userId).toBe(login.id);

    // The same login cannot be bound to a second doctor.
    const other = await createClinicalDoctor(owner, {
      primaryHospitalId: hospitalId, departmentId: dept.id, fullName: "Dr. Other", qualification: "MBBS",
      specialization: "ENT", registrationNo: "REG-DASH-LINK-2",
    });
    await expect(updateClinicalDoctor(owner, other.id, { version: other.version, userId: login.id })).rejects.toThrow(/already linked/);

    // A user from another tenant is rejected.
    const foreign = await db.user.findFirstOrThrow({ where: { tenantId: { not: base.tenantId } } }).catch(() => null);
    if (foreign) await expect(updateClinicalDoctor(owner, other.id, { version: other.version, userId: foreign.id })).rejects.toThrow(/not found/);

    const unlinked = await updateClinicalDoctor(owner, doc.id, { version: linked.version, userId: null });
    expect(unlinked.userId).toBeNull();
  });

  it("reception sees today's appointment and waiting queue", async () => {
    const d = await getRoleDashboard(as("Receptionist"));
    expect(tile(d, "Appointments today")).toBe(1);
    expect(tile(d, "Waiting in queue")).toBe(1);
    expect(tile(d, "New patients registered today")).toBe(1);
  });

  it("blood bank shows the quarantined, unscreened unit; billing and radiology are honestly empty", async () => {
    const b = await getRoleDashboard(as("BloodBankOfficer"));
    expect(tile(b, "In quarantine")).toBe(1);
    expect(tile(b, "Awaiting TTI screening")).toBe(1);
    expect(tile(b, "Units available")).toBe(0);
    expect(tile(await getRoleDashboard(as("BillingClerk")), "Invoices with balance due")).toBe(0);
    expect(tile(await getRoleDashboard(as("Radiologist")), "Studies awaiting report")).toBe(0);
  });

  it("never counts another tenant's records", async () => {
    await createPharmacy(
      { pharmacy: { name: "Other Tenant", code: "OTHER-PUNE", gstin: "27AAKFS3192P1Z6", dl: "MH-9999", pharmacist: "", address: "Pune", lang: "en" },
        owner: { name: "Other Owner", email: "owner2@test.in", phone: "9822000099", password: "long-enough-pw" },
        deployment: "lan", branches: [{ name: "Main", counters: 1 }], invites: [], backupKey: KEY, kitAck: true },
      { signup: true, product: "hospital" },
    );
    const t2 = await db.tenant.findFirstOrThrow({ where: { name: "Other Tenant" } });
    const u2 = await db.user.findFirstOrThrow({ where: { tenantId: t2.id } });
    const other = { ...owner, tenantId: t2.id, tenantName: t2.name, userId: u2.id, userName: u2.name };
    const h2 = (await bootstrapHospitalOrg(other, { orgCode: "OTH", orgName: "Other Org", firstHospital: { code: "O1", name: "Other One", bedCapacity: 5 } })).hospital.id;
    await collectBloodUnit(other, { hospitalId: h2, bloodGroup: "A+", component: "prbc" });
    await collectBloodUnit(other, { hospitalId: h2, bloodGroup: "B+", component: "prbc" });

    expect(tile(await getRoleDashboard(as("BloodBankOfficer")), "In quarantine")).toBe(1);
    expect(tile(await getRoleDashboard({ ...as("BloodBankOfficer"), tenantId: t2.id }), "In quarantine")).toBe(2);
  });
});
