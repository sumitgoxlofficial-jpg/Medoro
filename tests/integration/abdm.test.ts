import { randomInt } from "node:crypto";
import { toHmsCtx } from "@/domain/hms/context";
import { bootstrapHospitalOrg } from "@/domain/hms/org/service";
import { registerPatient } from "@/domain/hms/patient/service";
import { getHmsCtx } from "@/domain/hms/next-context";
import { afterEach, expect, it, vi } from "vitest";
import { db } from "@/server/db";
import { returningPatient } from "@/server/abdm/revisit";
import { identity } from "@/server/abdm/identity";
import { ctxFor, makePharmacy, resetDb } from "./helpers";

const login = vi.hoisted(() => ({ send: vi.fn(), confirm: vi.fn() }));
vi.mock("@/server/abdm/gateway", async importOriginal => ({ ...await importOriginal<typeof import("@/server/abdm/gateway")>(), mobileLogin: async () => login }));
afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });

it.each(["hospital", "pharmacy"] as const)("discards rejected %s challenges and prevents replay", async product => {
  await resetDb();
  await makePharmacy();
  const ctx = await ctxFor();
  let site = ctx.branchId;
  let id: string;
  if (product === "hospital") {
    await db.tenant.update({ where: { id: ctx.tenantId }, data: { product } });
    const owner = toHmsCtx(ctx);
    const { hospital } = await bootstrapHospitalOrg(owner, { orgCode: "ABDM", orgName: "Test hospital",
      firstHospital: { code: "T1", name: "First", bedCapacity: 2 } });
    site = hospital.id;
    id = (await registerPatient(owner, { hospitalId: site, firstName: "Test", lastName: "Patient", phone: "9810000001", gender: "female" })).id;
    vi.mocked(getHmsCtx).mockResolvedValue(owner);
    vi.stubEnv("HMIS_DATA_FLOWS", JSON.stringify({ "abdm.exchange": { destination: "https://abhasbx.abdm.gov.in",
      purpose: "test", approvedAt: new Date().toISOString(), approvedBy: "test" } }));
  } else {
    id = (await db.customer.create({ data: { tenantId: ctx.tenantId, phone: "9876543210", name: "Test" } })).id;
  }
  const prefix = product === "hospital" ? "ABDM_HMS" : "ABDM_PHARMACY";
  vi.stubEnv("ABDM_ENABLED", "true").stubEnv("ABDM_ENVIRONMENT", "sandbox")
    .stubEnv(prefix + "_CLIENT_ID", "test").stubEnv(prefix + "_CLIENT_SECRET", "test")
    .stubEnv("ABDM_SANDBOX_KEY", "ab".repeat(32)).stubEnv("ABDM_SANDBOX_FACILITIES", [product, ctx.tenantId, site].join(":"));
  login.send.mockResolvedValue("test-transaction");
  login.confirm.mockRejectedValueOnce(Error("Rejected"));
  const pending = await identity(ctx, { product, id, action: "send", number: "12345678901234", consent: true });
  if (!("challenge" in pending) || !pending.challenge) throw Error("Expected challenge");
  const verify = { product, id, action: "verify", challenge: pending.challenge, otp: String(randomInt(100000, 1000000)) } as const;
  await expect(identity(ctx, verify)).rejects.toThrow("Verification failed");
  await expect(identity(ctx, verify)).rejects.toThrow();
  expect(login.confirm).toHaveBeenCalledTimes(1);
  expect(await db.abdmSession.findUniqueOrThrow({ where: { id: pending.challenge } }))
    .toMatchObject({ status: "failed", sealed: null, binding: null, lookup: null });
  expect(await identity(ctx, { product, id, action: "status" })).toMatchObject({ linked: false });
});

it("binds sandbox consent to subject, session, branch and tenant, consumes once and clears on withdrawal", async () => {
  await resetDb();
  await makePharmacy();
  const ctx = await ctxFor();
  const { id } = await db.customer.create({ data: { tenantId: ctx.tenantId, phone: "9876543210", name: "Test" } });
  const base = { product: "pharmacy", id } as const;
  const send = { ...base, action: "send", number: "12345678901234", consent: true } as const;
  vi.stubEnv("ABDM_ENABLED", "false");
  await expect(identity(ctx, send)).rejects.toThrow();
  vi.stubEnv("ABDM_ENABLED", "true").stubEnv("ABDM_ENVIRONMENT", "sandbox")
    .stubEnv("ABDM_PHARMACY_CLIENT_ID", "test").stubEnv("ABDM_PHARMACY_CLIENT_SECRET", "test")
    .stubEnv("ABDM_SANDBOX_KEY", "ab".repeat(32)).stubEnv("ABDM_SANDBOX_FACILITIES", ctx.branches.map(b => "pharmacy:" + ctx.tenantId + ":" + b.id).join(","));
  for (const invalid of [{ readOnly: true }, { tenantId: "other" }, { perms: [] }]) {
    await expect(identity({ ...ctx, ...invalid }, send)).rejects.toThrow();
  }
  expect(login.send).not.toHaveBeenCalled();
  login.send.mockResolvedValue("private-transaction");
  const pending = await identity(ctx, send);
  if (!("challenge" in pending) || !pending.challenge) throw new Error("Expected pending challenge");
  const cancel = { ...base, action: "cancel", challenge: pending.challenge } as const;
  await expect(identity({ ...ctx, sessionId: "other" }, cancel)).rejects.toThrow();
  expect(await identity(ctx, cancel)).toEqual({ cancelled: true });
  expect(await db.abdmSession.findUniqueOrThrow({ where: { id: pending.challenge } }))
    .toMatchObject({ status: "withdrawn", sealed: null, binding: null });
  await expect(identity(ctx, { ...cancel, action: "verify", otp: String(randomInt(100000, 1000000)) })).rejects.toThrow();
  const result = await identity(ctx, send);
  if (!("challenge" in result) || !result.challenge) throw new Error("Missing challenge");
  const resend = { ...base, action: "resend", challenge: result.challenge } as const;
  expect(await identity(ctx, resend)).toMatchObject({ retrySeconds: expect.any(Number) });
  await db.abdmSession.update({ where: { id: result.challenge }, data: { updatedAt: new Date(Date.now() - 61000) } });
  const retries = await Promise.allSettled([identity(ctx, resend), identity(ctx, resend)]);
  const next = retries.flatMap(r => r.status === "fulfilled" && "challenge" in r.value && r.value.challenge ? [r.value.challenge] : []);
  expect(next).toHaveLength(1);
  await expect(identity(ctx, resend)).rejects.toThrow();
  const verify = { ...base, challenge: next[0], action: "verify", otp: String(randomInt(100000, 1000000)) } as const;
  const row = await db.abdmSession.findUniqueOrThrow({ where: { id: next[0] } });
  expect(row.sealed).not.toContain("private-transaction");
  await expect(identity({ ...ctx, sessionId: "other" }, verify)).rejects.toThrow();
  await expect(identity(await ctxFor("Owner", "Second"), verify)).rejects.toThrow();
  const attempts = await Promise.allSettled([identity(ctx, verify), identity(ctx, verify)]);
  expect(attempts.filter(r => r.status === "fulfilled")).toHaveLength(1);
  expect(login.confirm).toHaveBeenCalledTimes(1);
  expect(await identity(ctx, { ...base, action: "status" })).toMatchObject({ linked: true, changed: false });
  await db.customer.update({ where: { id }, data: { name: "Changed" } });
  expect(await identity(ctx, { ...base, action: "status" })).toMatchObject({ changed: true });
  await identity(ctx, { ...base, action: "unlink", confirmed: true });
  expect(await db.abdmSession.findUnique({ where: { id: row.id } })).toMatchObject({ sealed: null, lookup: null, status: "withdrawn" });
});

vi.mock("@/domain/hms/next-context", () => ({ getHmsCtx: vi.fn() }));

it("requires HMS approval, patient edit rights and a matching facility even with valid pharmacy settings", async () => {
  await resetDb();
  await makePharmacy();
  const ctx = await ctxFor();
  await db.tenant.update({ where: { id: ctx.tenantId }, data: { product: "hospital" } });
  const owner = toHmsCtx(ctx);
  const { hospital } = await bootstrapHospitalOrg(owner, { orgCode: "ABDM", orgName: "Test hospital", firstHospital: { code: "T1", name: "First", bedCapacity: 2 } });
  const { id } = await registerPatient(owner, { hospitalId: hospital.id, firstName: "Test", lastName: "Patient", phone: "9810000001", gender: "female" });
  const send = { product: "hospital", id, action: "send", number: "12345678901234", consent: true } as const;
  vi.mocked(getHmsCtx).mockResolvedValue(owner);
  vi.stubEnv("ABDM_ENABLED", "true").stubEnv("ABDM_ENVIRONMENT", "sandbox")
    .stubEnv("ABDM_HMS_CLIENT_ID", "test").stubEnv("ABDM_HMS_CLIENT_SECRET", "test")
    .stubEnv("ABDM_SANDBOX_KEY", "ab".repeat(32)).stubEnv("ABDM_SANDBOX_FACILITIES", "hospital:" + ctx.tenantId + ":" + hospital.id)
    .stubEnv("HMIS_DATA_FLOWS", "{}");
  await expect(identity(ctx, send)).rejects.toThrow();
  vi.stubEnv("HMIS_DATA_FLOWS", JSON.stringify({ "abdm.exchange": { destination: "https://abhasbx.abdm.gov.in", purpose: "test", approvedAt: new Date().toISOString(), approvedBy: "test" } }));
  vi.mocked(getHmsCtx).mockResolvedValueOnce({ ...owner, hmsPerms: new Set() });
  await expect(identity(ctx, send)).rejects.toThrow();
  login.send.mockResolvedValue("test-transaction");
  const pending = await identity(ctx, send);
  if (!("challenge" in pending) || !pending.challenge) throw new Error("Expected pending challenge");
  const cancel = { ...{ product: "hospital" as const, id }, action: "cancel", challenge: pending.challenge } as const;
  await expect(identity({ ...ctx, sessionId: "other" }, cancel)).rejects.toThrow();
  expect(await identity(ctx, cancel)).toEqual({ cancelled: true });
  expect(await db.abdmSession.findUniqueOrThrow({ where: { id: pending.challenge } }))
    .toMatchObject({ status: "withdrawn", sealed: null, binding: null });
  await expect(identity(ctx, { ...cancel, action: "verify", otp: String(randomInt(100000, 1000000)) })).rejects.toThrow();
  const sent = await identity(ctx, send);
  if (!("challenge" in sent) || !sent.challenge) throw new Error("Missing challenge");
  await db.abdmSession.update({ where: { id: sent.challenge }, data: { expiresAt: new Date(0) } });
  await expect(identity(ctx, { product: "hospital", id, action: "verify", challenge: sent.challenge, otp: String(randomInt(100000, 1000000)) })).rejects.toThrow();
  await expect(db.abdmSession.create({ data: { product: "hospital", tenantId: ctx.tenantId, facilityId: hospital.id, hospitalId: hospital.id,
    patientId: id, actorId: "other", expiresAt: new Date(), status: "pending" } })).rejects.toThrow();

  const patient = await db.patient.update({ where: { id }, data: { dob: new Date("1995-02-03") } });
  const revisit = { hospitalId: hospital.id, fullName: " TEST  patient ", phone: "+91 9810000001",
    gender: "female", dob: "1995-02-03", abhaNumber: "12-3456-7890-1234", uhid: patient.uhid };
  await expect(returningPatient(owner, revisit)).rejects.toThrow();
  const fresh = await identity(ctx, send);
  if (!("challenge" in fresh) || !fresh.challenge) throw Error("Missing challenge");
  await identity(ctx, { product: "hospital", id, action: "verify", challenge: fresh.challenge, otp: String(randomInt(100000, 1000000)) });
  expect(await returningPatient(owner, revisit)).toEqual({ id });
  expect(await returningPatient(owner, { ...revisit, uhid: "" })).toEqual({ id });
  for (const diff of [{ gender: "male" }, { dob: "1995-02-04" }, { fullName: "Other Patient" },
    { phone: "9810000002" }, { abhaNumber: "12345678901235" }, { uhid: "OTHER" },
    { abhaAddress: "other@sbx" }, { hospitalId: "wrong" }])
    await expect(returningPatient(owner, { ...revisit, ...diff })).rejects.toThrow();
  await expect(returningPatient({ ...owner, readOnly: true }, revisit)).rejects.toThrow();
  await expect(returningPatient({ ...owner, hmsPerms: new Set() }, revisit)).rejects.toThrow();
  expect(await db.patient.count({ where: { tenantId: ctx.tenantId } })).toBe(1);
  await identity(ctx, { product: "hospital", id, action: "unlink", confirmed: true });
  await expect(returningPatient(owner, revisit)).rejects.toThrow();
});
