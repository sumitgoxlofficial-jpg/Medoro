import { toHmsCtx } from "@/domain/hms/context";
import { bootstrapHospitalOrg } from "@/domain/hms/org/service";
import { generateKeyPairSync, randomUUID, sign } from "node:crypto";
import { afterEach, expect, it, vi } from "vitest";
import { db } from "@/server/db";
import { ctxFor, makePharmacy, resetDb } from "./helpers";
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
import { checkConnection } from "@/server/abdm/connection";
import { counterBoard, receiveScan, retryScan } from "@/server/abdm/share";
it.each(["hospital", "pharmacy"] as const)("%s isolates signed scans and acknowledges only after acceptance", async product => {
  await resetDb();
  await makePharmacy();
  const ctx = await ctxFor();
  let facilityId = ctx.branchId;
  if (product === "hospital") {
    await db.tenant.update({ where: { id: ctx.tenantId }, data: { product } });
    const { hospital } = await bootstrapHospitalOrg(toHmsCtx(ctx), { orgCode: "ABDM", orgName: "Test hospital",
      firstHospital: { code: "T1", name: "First", bedCapacity: 2 } });
    facilityId = hospital.id;
    vi.stubEnv("HMIS_DATA_FLOWS", JSON.stringify({ "abdm.exchange": { destination: "https://abhasbx.abdm.gov.in",
      purpose: "test", approvedAt: new Date().toISOString(), approvedBy: "test" } }));
  }
  const scope = [product, ctx.tenantId, facilityId].join(":");
  const prefix = product === "hospital" ? "HMS" : "PHARMACY";
  const keys = generateKeyPairSync("rsa", { modulusLength: 2048 });
  for (const [k,v] of Object.entries({
    ABDM_ENABLED: "true", ABDM_SANDBOX_SERVICE: "true", ABDM_ENVIRONMENT: "sandbox",
    ABDM_SANDBOX_KEY: "ab".repeat(32), [`ABDM_${prefix}_CLIENT_ID`]: "test", [`ABDM_${prefix}_CLIENT_SECRET`]: "secret",
    ABDM_SANDBOX_FACILITIES: scope, ABDM_LINK_CALLBACK_ENABLED: "true", ABDM_HIP_MAP: JSON.stringify({ [scope]: "hip" }),
    ABDM_CALLBACK_PUBLIC_KEY: keys.publicKey.export({ type: "spki", format: "pem" }).toString(),
    ABDM_CALLBACK_ISSUER: "issuer", ABDM_CALLBACK_SUBJECT: "gateway", ABDM_CALLBACK_AUDIENCE: "app",
  })) vi.stubEnv(k,v);
  const encode = (obj: object) => Buffer.from(JSON.stringify(obj)).toString("base64url");
  const raw = encode({ alg: "RS256" }) + "." + encode({ iss: "issuer", sub: "gateway", aud: "app", exp: Date.now()/1000 + 300 });
  const authorization = "Bearer " + raw + "." + sign("RSA-SHA256", Buffer.from(raw), keys.privateKey).toString("base64url");
  const fixture = { hip: "hip", counter: "6", patient: "demo", name: "Demo", gender: "M",
    number: "12345678901234", mobile: "9876543210", address: "demo@sbx" };
  vi.stubEnv("ABDM_SCAN_FIXTURES", JSON.stringify([fixture, { ...fixture, counter: "7" }]));
  vi.stubEnv("ABDM_SCAN_EXPIRY_UNIT", "minutes");
  const jobs: (() => Promise<void>)[] = [];
  const requestId = randomUUID();
  const scan = (id: string = requestId, context = "6", auth = authorization, phoneNumber = fixture.mobile) =>
    receiveScan(new Request("https://example.org", { method: "POST", headers: { authorization: auth,
      "x-hip-id": "hip", timestamp: new Date().toISOString(), "request-id": id, "content-type": "application/json" },
      body: JSON.stringify({ intent: "PROFILE_SHARE", metaData: { hipId: "hip", context, latitude: 20.5937, longitude: 78.9629 },
        profile: { patient: { yearOfBirth: "1990", address: { line: "Synthetic" }, name: fixture.name, gender: fixture.gender, abhaNumber: fixture.number,
          abhaAddress: fixture.address, phoneNumber } } }) }), fn => jobs.push(fn)).then(r => r.status);
  vi.stubEnv("ABDM_SCAN_ENABLED", "false");
  const site = { product, tenantId: ctx.tenantId, facilityId } as const;
  expect(await counterBoard(site)).toEqual([]);
  expect(await scan()).toBe(503);
  vi.stubEnv("ABDM_SCAN_ENABLED", "true");
  const initial = await counterBoard(site);
  expect(initial[0].url).toBe("https://phrsbx.abdm.gov.in/share-profile?hip-id=hip&counter-id=6");
  expect(initial[0].qr).toMatch(/^data:image\/png;base64,/);
  expect(await counterBoard({ ...site, facilityId: "other" })).toEqual([]);
  expect(await scan(requestId,"6","invalid")).toBe(401);
  expect(await scan(requestId,"6",authorization,"9876543211")).toBe(403);
  expect(await scan(requestId,"8")).toBe(403);
  const fetchMock = vi.fn(async (url: string, opts: RequestInit) =>
    url.endsWith("/sessions") ? Response.json({ accessToken: "session", expiresIn: 60 }) :
      new Response(null, { status: opts.headers ? 202 : 400 }));
  vi.stubGlobal("fetch", fetchMock);
  expect(await Promise.all([scan(),scan(randomUUID())])).toEqual([200,200]);
  expect(await scan(requestId,"7")).toBe(409);
  expect(fetchMock).not.toHaveBeenCalled();
  const queued = jobs.splice(0);
  await Promise.all([queued[0](), queued[0]()]);
  expect(fetchMock).toHaveBeenCalledTimes(2);
  await queued[1]();
  expect(fetchMock).toHaveBeenCalledTimes(4);
  const rows = await db.abdmScan.findMany();
  expect(rows.every(r => !r.deliveryUntil)).toBe(true);
  expect(rows).toHaveLength(2);
  expect(rows.every(r => r.delivered && r.token === rows[0].token)).toBe(true);
  const board = await counterBoard(site);
  expect(board[0].tokens).toEqual([{ number: rows[0].token, delivered: true }]);
  expect(board[1].tokens).toEqual([]);
  expect(JSON.stringify(board)).not.toContain(fixture.address);
  expect(JSON.stringify(rows)).not.toContain(fixture.number);
  expect(fetchMock.mock.calls[1][0]).toBe("https://dev.abdm.gov.in/api/hiecm/patient-share/v3/on-share");
  expect(JSON.parse(String(fetchMock.mock.calls[1][1].body))).toMatchObject({
    acknowledgement: { profile: { context: "6", tokenNumber: String(rows[0].token) } } });
  expect(await scan()).toBe(200);
  expect(jobs).toHaveLength(0);
  expect(await scan(randomUUID(),"7")).toBe(200);
  expect(await db.abdmScan.count({ where: { token: rows[0].token } })).toBe(2);
  const pending = await db.abdmScan.findFirstOrThrow({ where: { delivered: false } });
  fetchMock.mockResolvedValueOnce(Response.json({ accessToken: "expired", expiresIn: 0 }));
  await jobs.shift()!();
  expect(await db.abdmScan.count({ where: { delivered: false, deliveryUntil: null } })).toBe(1);
  expect(await scan(pending.requestId, "7")).toBe(200);
  expect(await retryScan({ ...site, facilityId: "wrong" })).toBe("unconfigured");
  vi.stubEnv("ABDM_SCAN_FIXTURES", JSON.stringify([{ ...fixture, counter: "7", address: "other@sbx" }]));
  expect(await retryScan(site)).toBe("mismatch");
  vi.stubEnv("ABDM_SCAN_FIXTURES", JSON.stringify([fixture, { ...fixture, counter: "7" }]));
  const beforeRetry = fetchMock.mock.calls.length;
  await expect(checkConnection({ ...ctx, readOnly: true }, facilityId, "retry-scan")).rejects.toThrow();
  if (product === "pharmacy") {
    expect(await checkConnection(ctx, facilityId, "retry-scan")).toBe("delivered");
    expect(await db.auditEvent.count({ where: { tenantId: ctx.tenantId, action: "ABDM scan retry delivered" } })).toBe(1);
  } else expect(await retryScan(site)).toBe("delivered");
  await jobs.shift()!();
  expect(await retryScan(site)).toBe("idle");
  expect(fetchMock.mock.calls.length).toBe(beforeRetry + 2);
  expect(JSON.parse(String(fetchMock.mock.calls.at(-1)![1].body))).toMatchObject({
    acknowledgement: { profile: { tokenNumber: String(pending.token) } }, response: { requestId: pending.requestId } });
  expect(await db.abdmScan.count({ where: { delivered: false } })).toBe(0);
  expect(new Headers(fetchMock.mock.calls.at(-1)![1].headers).get("REQUEST-ID")).toBe(pending.outboundId);
  const collision = randomUUID();
  const outcomes = await Promise.all([scan(collision, "6"), scan(collision, "7")]);
  expect(outcomes.sort()).toEqual([200, 409]);
  expect(jobs).toHaveLength(1);
  expect(await db.abdmScan.count({ where: { requestId: collision } })).toBe(1);
  const end = fetchMock.mock.calls.length;
  await db.abdmScan.update({ where: { requestId: collision }, data: { expiresAt: new Date(0) } });
  expect(await retryScan(site)).toBe("idle");
  await jobs.shift()!();
  expect(fetchMock.mock.calls.length).toBe(end);
});
