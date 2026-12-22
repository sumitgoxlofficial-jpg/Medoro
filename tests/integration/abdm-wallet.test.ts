import { generateKeyPairSync, randomUUID, sign } from "node:crypto";
import { afterEach, expect, it, vi } from "vitest";
import { POST as discover } from "@/app/api/v3/hip/patient/care-context/discover/route";
import { POST as init } from "@/app/api/v3/hip/link/care-context/init/route";
import { POST as confirm } from "@/app/api/v3/hip/link/care-context/confirm/route";
import { db } from "@/server/db";
import { clearExpiredAbdmSecrets } from "@/server/abdm/retention";
import { fingerprint, seal } from "@/server/abdm/vault";
import { ctxFor, makePharmacy, resetDb } from "./helpers";

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

it.each(["success", "expiry", "attempts"])("wallet discovery and confirmation: %s", async scenario => {
  await resetDb();
  await makePharmacy();
  const ctx = await ctxFor();
  const mobile = "9876543210", number = "12345678901234", address = "test@sbx";
  const { id } = await db.customer.create({ data: { tenantId: ctx.tenantId, phone: mobile, name: "Test" } });
  const scope = { product: "pharmacy", tenantId: ctx.tenantId, facilityId: ctx.branchId };
  const prefix = [scope.product, scope.tenantId, scope.facilityId, id];
  const key = Buffer.alloc(32, 11);
  const sessionId = randomUUID();
  await db.abdmSession.create({ data: { ...scope, id: sessionId, customerId: id, branchId: ctx.branchId, actorId: ctx.userId,
    status: "linked", expiresAt: new Date(Date.now() + 600000), binding: fingerprint(key, "subject", ...prefix, "Test", mobile, ""),
    sealed: seal(key, JSON.stringify([...prefix, sessionId]), JSON.stringify({ address, number })) } });
  const selector = prefix.slice(0,3).join(":");
  const pair = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const fixture = { ...scope, subjectId: id, hip: "provider", hiu: "wallet", mobile, gender: "U", yearOfBirth: 1990 };
  for (const [k,v] of Object.entries({ ABDM_ENABLED: "true", ABDM_SANDBOX_SERVICE: "true", ABDM_ENVIRONMENT: "sandbox",
    ABDM_SANDBOX_KEY: key.toString("hex"), ABDM_PHARMACY_CLIENT_ID: "synthetic", ABDM_PHARMACY_CLIENT_SECRET: "synthetic",
    ABDM_SANDBOX_FACILITIES: selector, ABDM_LINK_CALLBACK_ENABLED: "true", ABDM_HIP_MAP: JSON.stringify({ [selector]: fixture.hip }),
    ABDM_CALLBACK_PUBLIC_KEY: pair.publicKey.export({ type: "spki", format: "pem" }).toString(),
    ABDM_CALLBACK_ISSUER: "issuer", ABDM_CALLBACK_SUBJECT: "gateway", ABDM_CALLBACK_AUDIENCE: "app",
    ABDM_CARE_FIXTURES: prefix.join(":"), ABDM_WALLET_FIXTURE: JSON.stringify(fixture),
    SMS_PROVIDER: "twilio", TWILIO_ACCOUNT_SID: "test", TWILIO_AUTH_TOKEN: "test", TWILIO_FROM: "test" })) vi.stubEnv(k,v);
  const encode = (v: object) => Buffer.from(JSON.stringify(v)).toString("base64url");
  const raw = encode({ alg: "RS256" }) + "." + encode({ iss: "issuer", sub: "gateway", aud: "app", exp: Date.now()/1000 + 300 });
  const authorization = "Bearer " + raw + "." + sign("RSA-SHA256", Buffer.from(raw), pair.privateKey).toString("base64url");
  const call = (fn: typeof discover, body: object, requestId: string, headers = {}) => fn(new Request("https://example.org", {
    method: "POST", headers: { authorization, "request-id": requestId, timestamp: new Date().toISOString(),
      "content-type": "application/json", "x-hip-id": fixture.hip, ...headers }, body: JSON.stringify(body) })).then(r => r.status);
  let token = 0, sends = 0, fail = true;
  const replies: { id: string; body: { patient: object[]; link: { referenceNumber: string }; response: { requestId: string } } }[] = [];
  vi.stubGlobal("fetch", async (url: string, options: RequestInit) => {
    if (url.startsWith("https://api.twilio.com/")) {
      sends++;
      const params = new URLSearchParams(String(options.body));
      if (params.get("To") !== "+91" + mobile) throw Error("Wrong destination");
      token = Number(params.get("Body")?.match(/\d{6}/)?.[0]);
      return Response.json({ sid: "test" });
    }
    if (url.endsWith("/sessions")) return Response.json({ accessToken: "test", expiresIn: 60 });
    const headers = new Headers(options.headers);
    expect(url.startsWith("https://dev.abdm.gov.in/api/hiecm/user-initiated-linking/v3/")).toBe(true);
    if (url.endsWith("/on-discover")) expect(headers.get("x-hiu-id")).toBe("wallet");
    replies.push({ id: headers.get("request-id")!, body: JSON.parse(String(options.body)) });
    return new Response(null, { status: fail ? 503 : 202 });
  });
  const transactionId = randomUUID(), first = randomUUID(), second = randomUUID(), last = randomUUID();
  const patient = { id: address, gender: fixture.gender, name: "Test", yearOfBirth: 1990,
    verifiedIdentifiers: [{ type: "ABHA_NUMBER", value: number }] };
  const input = { transactionId, patient };
  expect(await call(discover, input, first)).toBe(503);
  vi.stubEnv("ABDM_WALLET_ENABLED","true");
  expect(await call(discover, input, first, { authorization: "invalid" })).toBe(401);
  expect(await call(discover, input, first, { "x-hip-id": "other" })).toBe(400);
  expect(await call(discover, { transactionId, patient: { ...patient, verifiedIdentifiers: [] } }, first)).toBe(400);
  expect(await call(discover, input, first)).toBe(503);
  fail = false;
  expect(await call(discover, input, first)).toBe(202);
  expect(await call(discover, input, first)).toBe(202);
  expect(await call(discover, input, randomUUID())).toBe(400);
  expect(replies).toHaveLength(2);
  expect(replies[0]).toEqual(replies[1]);
  expect(replies[0].body.response.requestId).toBe(first);
  const start = { transactionId, patient: replies[0].body.patient, abhaAddress: address };
  expect(await call(init, { ...start, transactionId: randomUUID() }, second)).toBe(400);
  expect(await call(init, { ...start, patient: [] }, second)).toBe(400);
  expect(await call(init, start, second)).toBe(200);
  expect(await call(init, start, second)).toBe(200);
  expect(sends).toBe(1);
  expect(replies[2].body.response.requestId).toBe(second);
  const linkRefNumber = replies[2].body.link.referenceNumber;
  const submit = (code: number, rid = last) => call(confirm, { confirmation: { linkRefNumber, token: code } }, rid);
  const wrong = token === 999999 ? token - 1 : token + 1;
  if (scenario === "expiry") {
    await db.abdmWallet.update({ where: { sessionId }, data: { expiresAt: new Date(0) } });
    expect(await submit(token)).toBe(400);
    await clearExpiredAbdmSecrets(new Date(Date.now() + 310000));
    expect(await db.abdmWallet.count()).toBe(0);
    return;
  }
  expect(await submit(wrong)).toBe(400);
  if (scenario === "attempts") {
    for (let i=0;i<4;i++) expect(await submit(wrong)).toBe(400);
    expect(await submit(token)).toBe(400);
    expect(replies).toHaveLength(3);
    return;
  }
  expect(await submit(token)).toBe(200);
  expect(await submit(token)).toBe(200);
  expect(await submit(wrong)).toBe(400);
  expect(await submit(token, randomUUID())).toBe(400);
  expect(replies).toHaveLength(4);
  expect(replies[3].body).toEqual({ patient: start.patient, response: { requestId: last } });
  expect(await call(discover, { ...input, transactionId: randomUUID() }, randomUUID())).toBe(400);
  expect(await db.abdmSession.findUnique({ where: { id: sessionId } })).toMatchObject({ careStatus: "linked" });
  const stored = JSON.stringify(await db.abdmWallet.findUnique({ where: { sessionId } }));
  for (const value of [mobile, address, number, transactionId]) expect(stored).not.toContain(value);
});
