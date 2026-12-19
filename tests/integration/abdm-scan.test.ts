import { generateKeyPairSync, randomUUID, sign } from "node:crypto";
import { afterEach, expect, it, vi } from "vitest";
import { db } from "@/server/db";
import { ctxFor, makePharmacy, resetDb } from "./helpers";
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
import { receiveScan } from "@/server/abdm/share";
it("isolates signed synthetic scans and acknowledges only after acceptance", async () => {
  await resetDb();
  await makePharmacy();
  const ctx = await ctxFor();
  const scope = "pharmacy:" + ctx.tenantId + ":" + ctx.branchId;
  const keys = generateKeyPairSync("rsa", { modulusLength: 2048 });
  for (const [k,v] of Object.entries({
    ABDM_ENABLED: "true", ABDM_SANDBOX_SERVICE: "true", ABDM_ENVIRONMENT: "sandbox",
    ABDM_SANDBOX_KEY: "ab".repeat(32), ABDM_PHARMACY_CLIENT_ID: "test", ABDM_PHARMACY_CLIENT_SECRET: "secret",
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
  const scan = (id = requestId, context = "6", auth = authorization, phoneNumber = fixture.mobile) =>
    receiveScan(new Request("https://example.org", { method: "POST", headers: { authorization: auth,
      "x-hip-id": "hip", timestamp: new Date().toISOString(), "request-id": id, "content-type": "application/json" },
      body: JSON.stringify({ intent: "PROFILE_SHARE", metaData: { hipId: "hip", context },
        profile: { patient: { name: fixture.name, gender: fixture.gender, abhaNumber: fixture.number,
          abhaAddress: fixture.address, phoneNumber } } }) }), fn => jobs.push(fn)).then(r => r.status);
  vi.stubEnv("ABDM_SCAN_ENABLED", "false");
  expect(await scan()).toBe(503);
  vi.stubEnv("ABDM_SCAN_ENABLED", "true");
  expect(await scan(requestId,"6","invalid")).toBe(401);
  expect(await scan(requestId,"6",authorization,"9876543211")).toBe(403);
  expect(await scan(requestId,"8")).toBe(403);
  const fetchMock = vi.fn(async (url: string, opts: RequestInit) =>
    url.endsWith("/sessions") ? Response.json({ accessToken: "session" }) :
      new Response(null, { status: opts.headers ? 202 : 400 }));
  vi.stubGlobal("fetch", fetchMock);
  expect(await Promise.all([scan(),scan(randomUUID())])).toEqual([200,200]);
  expect(await scan(requestId,"7")).toBe(409);
  expect(fetchMock).not.toHaveBeenCalled();
  for (const job of jobs.splice(0)) await job();
  const rows = await db.abdmScan.findMany();
  expect(rows).toHaveLength(2);
  expect(rows.every(r => r.delivered && r.token === rows[0].token)).toBe(true);
  expect(JSON.stringify(rows)).not.toContain(fixture.number);
  expect(fetchMock.mock.calls[1][0]).toBe("https://dev.abdm.gov.in/api/hiecm/patient-share/v3/on-share");
  expect(JSON.parse(String(fetchMock.mock.calls[1][1].body))).toMatchObject({
    acknowledgement: { profile: { context: "6", tokenNumber: String(rows[0].token) } } });
  expect(await scan()).toBe(200);
  expect(jobs).toHaveLength(0);
  expect(await scan(randomUUID(),"7")).toBe(200);
  expect(await db.abdmScan.count({ where: { token: rows[0].token } })).toBe(2);
});
