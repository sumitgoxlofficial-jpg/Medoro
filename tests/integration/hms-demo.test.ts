import { beforeAll, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { DEMO_CODE, DEMO_LOGINS, demoEnabled, demoTick, demoVisitor, resetDemoHospital } from "@/domain/hms/demo/service";
import { getCommandCentreMetrics } from "@/domain/hms/command/service";
import { toHmsCtx } from "@/domain/hms/context";
import { registerPatient } from "@/domain/hms/patient/service";
import { makePharmacy, resetDb } from "./helpers";

describe("HMS public demo hospital", () => {
  beforeAll(async () => {
    await resetDb();
    await makePharmacy(); // an unrelated real tenant that the reset must never touch
  });

  it("is off unless HMS_DEMO=1", () => {
    expect(demoEnabled({})).toBe(false);
    expect(demoEnabled({ HMS_DEMO: "1" })).toBe(true);
  });

  it("seeds a full fictional hospital, resets cleanly and leaves other tenants alone", async () => {
    const first = await resetDemoHospital();
    const counts = async (tenantId: string) => ({
      patients: await db.patient.count({ where: { tenantId } }),
      appts: await db.opdAppointment.count({ where: { tenantId } }),
      admissions: await db.ipdAdmission.count({ where: { tenantId } }),
      doctors: await db.doctorProfile.count({ where: { tenantId } }),
    });
    const c1 = await counts(first);
    expect(c1).toEqual({ patients: 20, appts: 12, admissions: 4, doctors: 4 });
    const pats = await db.patient.findMany({ where: { tenantId: first }, select: { lastName: true } });
    expect(pats.every((p) => p.lastName?.startsWith("Demo-"))).toBe(true);
    // Two doctors share General Medicine: their queue tokens must still be unique on the department's board.
    const toks = await db.opdQueueToken.findMany({ where: { tenantId: first }, select: { tokenNo: true } });
    expect(toks.length).toBeGreaterThan(4);
    expect(new Set(toks.map((t) => t.tokenNo)).size).toBe(toks.length);

    const second = await resetDemoHospital();
    expect(second).not.toBe(first);
    expect(await db.tenant.count({ where: { code: DEMO_CODE } })).toBe(1);
    expect(await counts(second)).toEqual(c1);
    expect(await db.patient.count({ where: { tenantId: first } })).toBe(0);
    expect(await db.tenant.count({ where: { code: "TEST-PUNE" } })).toBe(1);
  });

  it("refuses to purge a tenant using the demo code that is not marked as the demo", async () => {
    const t = await db.tenant.findUniqueOrThrow({ where: { code: DEMO_CODE } });
    await db.tenant.update({ where: { id: t.id }, data: { settings: {} } });
    await expect(resetDemoHospital()).rejects.toThrow(/not marked as the demo/);
    await db.tenant.update({ where: { id: t.id }, data: { settings: { demo: true } } });
  });

  it("signs visitors in as a read-only user who can see the HMS but not change it", async () => {
    const v = await demoVisitor();
    const u = await db.user.findUniqueOrThrow({ where: { id: v.id }, include: { role: true, tenant: true } });
    expect(u.isSupport).toBe(true);
    const br = await db.branch.findFirstOrThrow({ where: { tenantId: u.tenantId } });
    const ctx = toHmsCtx({
      tenantId: u.tenantId, tenantName: u.tenant.name, userId: u.id, userName: u.name, userEmail: "", realRole: u.role.name, role: u.role.name,
      perms: u.role.permissions, branchId: br.id, branchName: br.name, branchCode: br.code, branches: [], lang: "en", sessionId: "t",
      counterId: null, counterName: null, readOnly: true,
    });
    const hospital = await db.hospital.findFirstOrThrow({ where: { tenantId: u.tenantId } });
    const m = await getCommandCentreMetrics(ctx, { hospitalId: hospital.id });
    expect(m.kpis.ipdActiveCount).toBe(4);
    await expect(registerPatient(ctx, { hospitalId: hospital.id, firstName: "X", lastName: "Y", gender: "male", phone: "9000099999" } as never)).rejects.toThrow();
  });

  it("rebuilds itself when the day changes, and not more often", async () => {
    const before = await db.tenant.findUniqueOrThrow({ where: { code: DEMO_CODE } });
    process.env.HMS_DEMO = "1";
    try {
      await demoTick(new Date());
      expect((await db.tenant.findUniqueOrThrow({ where: { code: DEMO_CODE } })).id).toBe(before.id);
      await demoVisitor("admin", new Date(Date.now() + 2 * 86_400_000));
      expect((await db.tenant.findUniqueOrThrow({ where: { code: DEMO_CODE } })).id).not.toBe(before.id);
    } finally { delete process.env.HMS_DEMO; }
  });

  it("has a read-only login for every demo role, and the doctor login owns a doctor profile with patients", async () => {
    for (const l of DEMO_LOGINS) {
      const v = await demoVisitor(l.key);
      const u = await db.user.findUniqueOrThrow({ where: { id: v.id }, include: { role: true } });
      expect(u.isSupport).toBe(true);
      expect(u.role.name).toBe(l.role);
    }
    const doc = await db.doctorProfile.findFirstOrThrow({ where: { userId: (await demoVisitor("doctor")).id } });
    expect(await db.opdAppointment.count({ where: { doctorId: doc.id } })).toBeGreaterThan(0);
  });

  it("builds on a hosted database too (production runs on Supabase)", async () => {
    const real = process.env.DATABASE_URL;
    process.env.DATABASE_URL = "postgresql://postgres:x@db.example123.supabase.co:5432/postgres"; // only read by the setup check
    try {
      const id = await resetDemoHospital();
      expect(await db.patient.count({ where: { tenantId: id } })).toBe(20);
    } finally { process.env.DATABASE_URL = real; }
  });

  it("a build that stopped part-way is not counted as today's demo and is rebuilt", async () => {
    const t = await db.tenant.findUniqueOrThrow({ where: { code: DEMO_CODE } });
    expect((t.settings as { seededOn?: string }).seededOn).toBeTruthy(); // set only once the build finished
    await db.tenant.update({ where: { id: t.id }, data: { settings: { demo: true } } }); // as if it had failed half-way
    await demoVisitor("doctor");
    const after = await db.tenant.findUniqueOrThrow({ where: { code: DEMO_CODE } });
    expect(after.id).not.toBe(t.id);
    expect(await db.opdPreRegistration.count({ where: { tenantId: after.id } })).toBe(1);
  });
});
