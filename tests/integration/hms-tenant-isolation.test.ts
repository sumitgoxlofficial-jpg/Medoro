import { beforeAll, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { toHmsCtx, type HmsCtx } from "@/domain/hms/context";
import { bootstrapHospitalOrg } from "@/domain/hms/org/service";
import { collectBloodUnit, registerBloodDonor, screenBloodUnit } from "@/domain/hms/clinical-ops/service";
import {
  completeServiceTicket,
  createHospitalServiceTicket,
  filePatientGrievance,
  resolvePatientGrievance,
} from "@/domain/hms/operations/service";
import { createPharmacy } from "@/domain/identity/service";
import { ctxFor, KEY, makePharmacy, resetDb } from "./helpers";

/**
 * Regression suite for mutation-by-bare-id defects (audit finding HMS-P0-01..04):
 * an authorised caller must not be able to modify another hospital's or another tenant's
 * ticket, grievance, blood unit or donor by supplying a foreign id with their own hospitalId.
 */
describe("HMS tenant + hospital isolation on id-addressed mutations", () => {
  let tenantA: HmsCtx;
  let tenantB: HmsCtx;
  let hospA1: string;
  let hospA2: string;
  let hospB: string;

  beforeAll(async () => {
    await resetDb();
    await makePharmacy();
    tenantA = toHmsCtx(await ctxFor("Owner", "Main"));
    await createPharmacy({
      pharmacy: { name: "Other Tenant", code: "OTHER-PUNE", gstin: "27AAKFS3192P1Z6", dl: "MH-9999", pharmacist: "", address: "Pune", lang: "en" },
      owner: { name: "Other Owner", email: "owner2@test.in", phone: "9822000099", password: "long-enough-pw" },
      deployment: "lan",
      branches: [{ name: "Main", counters: 1 }],
      invites: [],
      backupKey: KEY,
      kitAck: true,
    }, { signup: true, product: "hospital" });
    const t2 = await db.tenant.findFirstOrThrow({ where: { name: "Other Tenant" } });
    const u2 = await db.user.findFirstOrThrow({ where: { tenantId: t2.id } });
    tenantB = { ...tenantA, tenantId: t2.id, tenantName: t2.name, userId: u2.id, userName: u2.name };

    hospA1 = (await bootstrapHospitalOrg(tenantA, { orgCode: "AAA", orgName: "Org A", firstHospital: { code: "A1", name: "A One", bedCapacity: 10 } })).hospital.id;
    hospB = (await bootstrapHospitalOrg(tenantB, { orgCode: "BBB", orgName: "Org B", firstHospital: { code: "B1", name: "B One", bedCapacity: 10 } })).hospital.id;
    const a2 = await db.hospital.create({
      data: { tenantId: tenantA.tenantId, organizationId: (await db.hospital.findUniqueOrThrow({ where: { id: hospA1 } })).organizationId, code: "A2", name: "A Two" },
    });
    hospA2 = a2.id;
  });

  it("rejects completing a service ticket owned by another tenant or another hospital", async () => {
    const foreign = await createHospitalServiceTicket(tenantB, { hospitalId: hospB, serviceArea: "diet_nutrition", summary: "Tenant B ticket" });
    const sibling = await createHospitalServiceTicket(tenantA, { hospitalId: hospA2, serviceArea: "diet_nutrition", summary: "Sibling hospital ticket" });

    await expect(completeServiceTicket(tenantA, hospA1, foreign.id, "completed")).rejects.toThrow(/not found/i);
    await expect(completeServiceTicket(tenantA, hospA1, sibling.id, "completed")).rejects.toThrow(/not found/i);
    expect((await db.hospitalServiceTicket.findUniqueOrThrow({ where: { id: foreign.id } })).status).not.toBe("completed");

    const own = await createHospitalServiceTicket(tenantA, { hospitalId: hospA1, serviceArea: "diet_nutrition", summary: "Own ticket" });
    expect((await completeServiceTicket(tenantA, hospA1, own.id, "completed")).status).toBe("completed");
  });

  it("rejects resolving a grievance owned by another tenant", async () => {
    const g = await filePatientGrievance(tenantB, { hospitalId: hospB, category: "billing", description: "Foreign grievance" });
    await expect(resolvePatientGrievance(tenantA, hospA1, g.id, "forged resolution")).rejects.toThrow(/not found/i);
    expect((await db.patientGrievance.findUniqueOrThrow({ where: { id: g.id } })).status).toBe("open");
  });

  it("rejects TTI screening of a blood unit owned by another tenant and donor linkage across tenants", async () => {
    const donorB = await registerBloodDonor(tenantB, { hospitalId: hospB, fullName: "Foreign Donor", bloodGroup: "O+", gender: "male", phone: "9000000001" });
    const unitB = await collectBloodUnit(tenantB, { hospitalId: hospB, bloodGroup: "O+", component: "prbc" });

    // Attempt to flip a reactive/pending foreign unit to "cleared".
    await expect(screenBloodUnit(tenantA, { hospitalId: hospA1, unitId: unitB.id })).rejects.toThrow(/not found/i);
    expect((await db.bloodUnit.findUniqueOrThrow({ where: { id: unitB.id } })).screeningStatus).toBe("pending");

    // Attempt to bump a foreign donor's donation counters via a unit collected in our hospital.
    await expect(collectBloodUnit(tenantA, { hospitalId: hospA1, donorId: donorB.id, bloodGroup: "O+", component: "prbc" })).rejects.toThrow(/donor not found/i);
    expect((await db.bloodDonor.findUniqueOrThrow({ where: { id: donorB.id } })).totalDonations).toBe(0);
  });

  it("enforces donor safety: interval since last donation, deferral and blood-group match", async () => {
    const donor = await registerBloodDonor(tenantA, { hospitalId: hospA1, fullName: "Eligible Donor", bloodGroup: "B+", gender: "male", phone: "9000000002" });
    await collectBloodUnit(tenantA, { hospitalId: hospA1, donorId: donor.id, bloodGroup: "B+", component: "prbc" });
    // Immediately donating again is inside the interval.
    await expect(collectBloodUnit(tenantA, { hospitalId: hospA1, donorId: donor.id, bloodGroup: "B+", component: "prbc" })).rejects.toThrow(/not eligible to donate until/i);
    expect((await db.bloodDonor.findUniqueOrThrow({ where: { id: donor.id } })).totalDonations).toBe(1);

    const wrongGroup = await registerBloodDonor(tenantA, { hospitalId: hospA1, fullName: "Group Donor", bloodGroup: "A+", gender: "female", phone: "9000000003" });
    await expect(collectBloodUnit(tenantA, { hospitalId: hospA1, donorId: wrongGroup.id, bloodGroup: "O-", component: "prbc" })).rejects.toThrow(/does not match donor/i);

    const deferred = await registerBloodDonor(tenantA, { hospitalId: hospA1, fullName: "Deferred Donor", bloodGroup: "O+", gender: "male", phone: "9000000004" });
    await db.bloodDonor.update({ where: { id: deferred.id }, data: { deferralReason: "Low haemoglobin" } });
    await expect(collectBloodUnit(tenantA, { hospitalId: hospA1, donorId: deferred.id, bloodGroup: "O+", component: "prbc" })).rejects.toThrow(/deferred/i);
    expect((await db.bloodUnit.count({ where: { donorId: deferred.id } }))).toBe(0);
  });
});
