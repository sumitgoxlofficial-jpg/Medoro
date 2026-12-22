import { POST as updateCallback } from "@/app/api/v3/links/context/on-notify/route";
import { POST as hipNotice } from "@/app/api/v3/consent/request/hip/notify/route";
import { receiveHiu } from "@/server/abdm/hiu";
import { POST as receiveCare } from "@/app/api/v3/link/on_carecontext/route";
import { randomInt, generateKeyPairSync, randomUUID, sign } from "node:crypto";
import { afterEach, expect, it, vi } from "vitest";
import { clearExpiredAbdmSecrets } from "@/server/abdm/retention";
import { db } from "@/server/db";
import { command, identity } from "@/server/abdm/identity";
import { POST } from "@/app/api/v3/hip/token/on-generate-token/route";
import { ctxFor, makePharmacy, resetDb } from "./helpers";

vi.mock("@/server/abdm/gateway", async original => ({
  ...await original<typeof import("@/server/abdm/gateway")>(),
  mobileLogin: async () => ({ send: async () => "transaction", confirm: async () => true }),
}));
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

it("rejects callbacks by default", async () => {
  vi.stubEnv("ABDM_LINK_CALLBACK_ENABLED", "false");
  expect((await POST(new Request("https://example.org"))).status).toBe(503);
});

it.each([[true, "REVOKED"], [true, "EXPIRED"], [true, "HIU"], [false, "NONE"]] as const)(
  "binds signed callbacks, success=%s, stop=%s, to a pending verified link", async (success, stop) => {
  await resetDb();
  await makePharmacy();
  const ctx = await ctxFor();
  const { id } = await db.customer.create({ data: { tenantId: ctx.tenantId, phone: "9876543210", name: "Test" } });
  const scope = "pharmacy:" + ctx.tenantId + ":" + ctx.branchId;
  const keys = generateKeyPairSync("rsa", { modulusLength: 2048 });
  for (const [k,v] of Object.entries({
    ABDM_ENABLED: "true", ABDM_SANDBOX_SERVICE: "true", ABDM_ENVIRONMENT: "sandbox",
    ABDM_SANDBOX_KEY: "ab".repeat(32), ABDM_PHARMACY_CLIENT_ID: "test", ABDM_PHARMACY_CLIENT_SECRET: "secret",
    ABDM_SANDBOX_FACILITIES: scope, ABDM_LINK_CALLBACK_ENABLED: "true", ABDM_HIP_MAP: JSON.stringify({ [scope]: "hip" }),
    ABDM_CALLBACK_PUBLIC_KEY: keys.publicKey.export({ type: "spki", format: "pem" }).toString(),
    ABDM_CALLBACK_ISSUER: "issuer", ABDM_CALLBACK_SUBJECT: "gateway", ABDM_CALLBACK_AUDIENCE: "app",
  })) vi.stubEnv(k,v);
  const base = { id, product: "pharmacy" } as const;
  const abhaAddress = "test@sbx";
  const sent = await identity(ctx, { ...base, action: "send", method: "abha-address", number: "12345678901234",
    address: abhaAddress, consent: true });
  if (!("challenge" in sent) || !sent.challenge) throw Error("Missing challenge");
  await identity(ctx, { ...base, action: "verify", otp: String(randomInt(100000, 1000000)), challenge: sent.challenge });
  let requestId = "";
  vi.stubGlobal("fetch", async (url: string, opts: RequestInit) => {
    if (url.endsWith("/sessions")) return Response.json({ expiresIn: 60, accessToken: "test" });
    expect(url).toBe("https://dev.abdm.gov.in/api/hiecm/v3/token/generate-token");
    requestId = new Headers(opts.headers).get("request-id")!;
    expect(await db.abdmSession.count({ where: { linkRequest: requestId, linkResult: "pending" } })).toBe(1);
    return new Response(null, { status: 202 });
  });
  const cmd = { ...base, action: "generate-link", gender: "U", yearOfBirth: 1990, consent: true };
  expect(command.safeParse({ ...cmd, consent: false }).success).toBe(false);
  const status = () => identity(ctx, { ...base, action: "status" });
  expect(await status()).toMatchObject({ canRequest: true, linkStatus: null });
  await identity(ctx, command.parse(cmd));
  expect(await status()).toMatchObject({ linkStatus: "pending" });
  const encode = (obj: object) => Buffer.from(JSON.stringify(obj)).toString("base64url");
  const raw = encode({ alg: "RS256" }) + "." + encode({ iss: "issuer", sub: "gateway", aud: "app", exp: Date.now()/1000 + 300 });
  const authorization = "Bearer " + raw + "." + sign("RSA-SHA256", Buffer.from(raw), keys.privateKey).toString("base64url");
  const body = { abhaAddress, response: { requestId }, ...(success ? { linkToken: "sensitive" } :
    { error: { code: "ABDM-1024", message: "refused" } }) };
  async function post(extra = {}, headers = {}) {
    const res = await POST(new Request("https://example.org", { method: "POST", headers: { authorization,
      "x-hip-id": "hip", timestamp: new Date().toISOString(), "request-id": randomUUID(), "content-type": "application/json",
      ...headers }, body: JSON.stringify({ ...body, ...extra }) }));
    return res.status;
  }
  expect(await post({}, { authorization: authorization + "bad" })).toBe(401);
  expect(await post({}, { timestamp: new Date(0).toISOString() })).toBe(400);
  expect(await post({}, { "x-hip-id": "wrong" })).toBe(400);
  expect(await post({ abhaAddress: "other@sbx" })).toBe(400);
  expect(await post({ response: { requestId: randomUUID() } })).toBe(400);
  expect(await Promise.all([post(), post()])).toEqual([200, 200]);
  expect(await post({ linkToken: "other" })).toBe(400);
  const record = await db.abdmSession.findUniqueOrThrow({ where: { linkRequest: requestId } });
  expect(await status()).toMatchObject({ linkStatus: success ? "ready" : "failed" });
  expect(await status()).not.toHaveProperty("linkSecret");
  expect(record.linkResult).toBe(success ? "ready" : "failed");
  expect(!!record.linkSecret).toBe(success);
  expect(JSON.stringify(record)).not.toContain("sensitive");
  expect((await clearExpiredAbdmSecrets(new Date()))[1].count).toBe(0);
  if (success) {
    const link = { ...base, action: "link-care", consent: true } as const;
    expect(command.safeParse({ ...link, consent: false }).success).toBe(false);
    await expect(identity(ctx, link)).rejects.toThrow();
    vi.stubEnv("ABDM_CARE_FIXTURES", scope + ":" + id);
    expect(await status()).toMatchObject({ canCare: true });
    let careId = "";
    let linkedRefs: { patientReference: string; careContextReference: string };
    vi.stubGlobal("fetch", async (url: string, opts: RequestInit) => {
      if (url.endsWith("/sessions")) return Response.json({ expiresIn: 60, accessToken: "test" });
      expect(url).toBe("https://dev.abdm.gov.in/api/hiecm/hip/v3/link/carecontext");
      const headers = new Headers(opts.headers);
      careId = headers.get("request-id")!;
      const patient = JSON.parse(String(opts.body)).patient[0];
      linkedRefs = { patientReference: patient.referenceNumber, careContextReference: patient.careContexts[0].referenceNumber };
      expect(headers.get("x-link-token")).toBe("sensitive");
      expect(headers.get("x-hip-id")).toBe("hip");
      expect(String(opts.body)).not.toContain(id);
      expect(JSON.parse(String(opts.body))).toMatchObject({ abhaAddress, patient: [{ count: 1, hiType: "Prescription" }] });
      expect(await db.abdmSession.count({ where: { careRequest: careId, careStatus: "pending" } })).toBe(1);
      return new Response(null, { status: 202 });
    });
    const callback = async (ok = true, hip = "hip", address = abhaAddress) =>
      (await receiveCare(new Request("https://example.org", { method: "POST", headers: { authorization,
        "request-id": randomUUID(), "x-hip-id": hip, timestamp: new Date().toISOString(), "content-type": "application/json" },
        body: JSON.stringify({ response: { requestId: careId }, abhaAddress: address,
          ...(ok ? { status: "Successfully Linked care context" } :
            { status: "Failed to link care context", error: { code: "ABDM-1038", message: "Denied" } }) }) }))).status;
    await identity(ctx, link);
    expect(await status()).toMatchObject({ careStatus: "pending" });
    expect(await callback(true, "wrong")).toBe(400);
    expect(await callback(true, "hip", "wrong@sbx")).toBe(400);
    expect(await callback(false)).toBe(200);
    expect(await status()).toMatchObject({ careStatus: "failed" });
    expect(await callback()).toBe(400);
    await identity(ctx, link);
    expect(await Promise.all([callback(), callback()])).toEqual([200, 200]);
    expect(await status()).toMatchObject({ careStatus: "linked" });
    expect(await callback(false)).toBe(400);
    const update = { ...base, action: "notify-context", consent: true } as const;
    expect(command.safeParse({ ...update, consent: false }).success).toBe(false);
    expect(command.safeParse({ ...update, patientReference: "other" }).success).toBe(false);
    await expect(identity(ctx, update)).rejects.toThrow();
    vi.stubEnv("ABDM_CONTEXT_UPDATE_ENABLED", "true");
    expect(await status()).toMatchObject({ canNotify: true });
    const sent: string[] = [];
    vi.stubGlobal("fetch", async (url: string, opts: RequestInit) => {
      if (url.endsWith("/sessions")) return Response.json({ expiresIn: 60, accessToken: "test" });
      const h = new Headers(opts.headers);
      expect(url).toBe("https://dev.abdm.gov.in/api/hiecm/hip/v3/link/context/notify");
      expect(h.get("x-hip-id")).toBe("hip");
      expect(h.get("authorization")).toBe("Bearer test");
      expect(h.has("x-link-token")).toBe(false);
      const notification = JSON.parse(String(opts.body)).notification;
      expect(notification).toEqual({ patient: { id: abhaAddress }, hip: { id: "hip" }, hiTypes: ["Prescription"],
        date: expect.any(String), careContext: linkedRefs });
      sent.push(h.get("request-id")!);
      return new Response(null, { status: 202 });
    });
    const complete = async (requestId: string, ok = true, hip = "hip", auth = authorization) =>
      (await updateCallback(new Request("https://example.org", { method: "POST",
        headers: { authorization: auth, "request-id": randomUUID(), timestamp: new Date().toISOString(),
          "content-type": "application/json", "x-hip-id": hip },
        body: JSON.stringify({ response: { requestId }, acknowledgement: { status: ok ? "SUCCESS" : "ERRORED" },
          ...(!ok && { error: { code: "ABDM-1006", message: "No links" } }) }) }))).status;
    const attempts = await Promise.allSettled([identity(ctx, update), identity(ctx, update)]);
    expect(attempts.filter(r => r.status === "fulfilled")).toHaveLength(1);
    expect(sent).toHaveLength(1);
    expect(await status()).toMatchObject({ contextStatus: "pending" });
    expect(await complete(sent[0], true, "hip", "invalid")).toBe(401);
    expect(await complete(sent[0], true, "wrong")).toBe(400);
    expect(await complete(randomUUID())).toBe(400);
    expect(await complete(sent[0], false)).toBe(200);
    expect(await complete(sent[0])).toBe(400);
    expect(await status()).toMatchObject({ contextStatus: "failed" });
    await identity(ctx, update);
    await db.abdmSession.update({ where: { id: record.id }, data: { contextUntil: new Date(0) } });
    expect(await complete(sent[1])).toBe(400);
    expect(await status()).toMatchObject({ contextStatus: "unconfirmed" });
    await identity(ctx, update);
    expect(await complete(sent[1])).toBe(400);
    expect(await Promise.all([complete(sent[2]), complete(sent[2])])).toEqual([200, 200]);
    expect(await complete(sent[2], false)).toBe(400);
    expect(await status()).toMatchObject({ contextStatus: "confirmed" });
    const init = { ...base, action: "init-consent", consent: true } as const;
    const poll = { ...base, action: "poll-consent" } as const;
    expect(command.safeParse({ ...init, consent: false }).success).toBe(false);
    await expect(identity(ctx, init)).rejects.toThrow();
    const fixture = { product: "pharmacy", tenantId: ctx.tenantId, facilityId: ctx.branchId, actorId: ctx.userId,
      subjectId: id, hip: "hip", hiu: "hiu", purposeUri: "https://example.org/care",
      requester: { name: "Synthetic", identifier: { type: "REG", value: "TEST", system: "https://example.org" } } };
    vi.stubEnv("ABDM_HIU_FIXTURE", JSON.stringify({ ...fixture, actorId: "other" }));
    expect(await status()).toMatchObject({ canHiu: false });
    vi.stubEnv("ABDM_HIU_FIXTURE", JSON.stringify(fixture));
    expect(await status()).toMatchObject({ canHiu: true });
    const consentId = randomUUID();
    let correlation = "";
    const ackIds: string[] = [];
    const providerAcks: { id: string; body: unknown }[] = [];
    let failAck = false;
    let fetchRequest = "";
    let fetchedId = "";
    let requestScope: { careContexts: object[]; permission: { dateRange: object; dataEraseAt: string; frequency: object } };
    vi.stubGlobal("fetch", async (url: string, options: RequestInit) => {
      if (url.endsWith("/sessions")) return Response.json({ expiresIn: 60, accessToken: "test" });
      const headers = new Headers(options.headers);
      if (url.endsWith("/consent/v3/request/hip/on-notify")) {
        expect(headers.get("authorization")).toBe("Bearer test");
        providerAcks.push({ id: headers.get("request-id")!, body: JSON.parse(String(options.body)) });
        return new Response(null, { status: failAck ? 503 : 202 });
      }
      expect(headers.get("x-hiu-id")).toBe("hiu");
      const payload = JSON.parse(String(options.body));
      if (url.endsWith("/consent/v3/fetch")) {
        fetchedId = payload.consentId;
        fetchRequest = headers.get("request-id")!;
        expect(await db.abdmSession.count({ where: { fetchRequest, fetchStatus: "pending" } })).toBe(1);
      } else if (url.endsWith("/on-notify")) {
        expect(payload.acknowledgement[0].status).toBe("OK");
        ackIds.push(headers.get("request-id")!);
        if (failAck) return new Response(null, { status: 503 });
      } else {
        correlation = headers.get("request-id")!;
        expect(await db.abdmSession.count({ where: { hiuRequest: correlation } })).toBe(1);
        if (url.endsWith("/init")) {
          requestScope = payload.consent;
          expect(payload.consent).toMatchObject({ patient: { id: abhaAddress }, hiTypes: ["Prescription"],
            hip: { id: "hip" }, hiu: { id: "hiu" }, permission: { accessMode: "VIEW" } });
          expect(String(options.body)).not.toContain(ctx.tenantId);
        } else expect(payload).toEqual({ consentRequestId: consentId });
      }
      return new Response(null, { status: 202 });
    });
    const send = async (kind: "init" | "status" | "notify" | "fetch", payload: object, hiu = "hiu", auth = authorization, inbound: string = randomUUID()) =>
      (await receiveHiu(new Request("https://example.org", { method: "POST", headers: {
        authorization: auth, "x-hiu-id": hiu, timestamp: new Date().toISOString(),
        "request-id": inbound, "content-type": "application/json" },
        body: JSON.stringify(kind === "notify" ? payload : { response: { requestId: correlation }, ...payload }) }), kind)).status;
    await identity(ctx, init);
    expect(await status()).toMatchObject({ hiuStatus: "PENDING" });
    const accepted = { consentRequest: { id: consentId } };
    expect(await send("init", accepted, "other")).toBe(400);
    expect(await send("init", accepted, "hiu", "invalid")).toBe(401);
    expect(await send("init", { ...accepted, response: { requestId: randomUUID() } })).toBe(400);
    expect(await send("init", accepted)).toBe(200);
    expect(await send("init", accepted)).toBe(200);
    expect(await status()).toMatchObject({ hiuStatus: "REQUESTED" });
    expect(JSON.stringify(await db.abdmSession.findUnique({ where: { id: record.id } }))).not.toContain(consentId);
    await identity(ctx, poll);
    expect(await send("status", { consentRequest: { id: randomUUID(), status: "REQUESTED" } })).toBe(400);
    const requested = { consentRequest: { id: consentId, status: "REQUESTED" } };
    expect(await send("status", requested)).toBe(200);
    const notice = { reason: null, consentRequestId: consentId, consentArtefacts: [{ id: randomUUID() }] };
    notice.consentArtefacts.push({ id: randomUUID() });
    const grant = { notification: { ...notice, status: "GRANTED" } };
    const refs = notice.consentArtefacts;
    const withRefs = (consentArtefacts: typeof refs) => ({
      notification: { ...grant.notification, consentArtefacts },
    });
    expect(await send("notify", withRefs([]))).toBe(400);
    expect(await send("notify", withRefs([refs[0], refs[0]]))).toBe(400);
    expect(await Promise.all([send("notify", grant), send("notify", withRefs([...refs].reverse()))]))
      .toEqual([200, 200]);
    const inbound = randomUUID();
    const replay = (body: object = grant) => send("notify", body, "hiu", authorization, inbound);
    failAck = true;
    expect(await replay()).toBe(503);
    failAck = false;
    expect(await replay()).toBe(200);
    expect(await replay()).toBe(200);
    expect(ackIds).toHaveLength(4);
    expect(ackIds[3]).toBe(ackIds[2]);
    expect(await replay(withRefs([refs[0]]))).toBe(409);
    const notices = await db.abdmNotification.findMany({ where: { sessionId: record.id } });
    expect(notices).toHaveLength(3);
    expect(JSON.stringify(notices)).not.toContain(refs[0].id);
    const readReceipt = () => db.abdmSession.findUniqueOrThrow({ where: { id: record.id }, select: { hiuSecret: true } });
    const receipt = await readReceipt();
    expect(receipt.hiuSecret).toBeTruthy();
    for (const ref of refs) {
      expect(receipt.hiuSecret).not.toContain(ref.id);
      expect(JSON.stringify(await status())).not.toContain(ref.id);
    }
    expect(await send("notify", withRefs([refs[0]]))).toBe(400);
    expect(await send("notify", withRefs([refs[0], { id: randomUUID() }]))).toBe(400);
    expect(await readReceipt()).toEqual(receipt);
    expect(await status()).toMatchObject({ hiuStatus: "GRANTED" });
    const fetchConsent = { ...base, action: "fetch-consent" } as const;
    expect(command.safeParse({ ...fetchConsent, consentId }).success).toBe(false);
    const answer = (change = {}) => ({ error: null, response: { requestId: fetchRequest }, consent: {
      status: "GRANTED", signature: "dGVzdA==", consentDetail: {
        ...requestScope, hip: { id: "hip", name: "Test HIP" }, hiu: { id: "hiu", name: "Test HIU" }, consentId: fetchedId, schemaVersion: "v3", consentManager: { id: "sbx" },
        createdAt: new Date().toISOString(), lastUpdated: new Date().toISOString(),
        dataEraseAt: requestScope.permission.dataEraseAt, frequency: requestScope.permission.frequency, ...change,
      },
    } });
    expect(await identity(ctx, fetchConsent)).toEqual({ fetchPending: true });
    const first = fetchedId;
    expect(refs.map(x => x.id)).toContain(first);
    await expect(identity(ctx, fetchConsent)).rejects.toThrow();
    expect(await send("fetch", answer(), "other")).toBe(400);
    expect(await send("fetch", answer(), "hiu", "invalid")).toBe(401);
    expect(await send("fetch", answer({ consentId: randomUUID() }))).toBe(400);
    expect(await send("fetch", answer({ patient: { id: "other@sbx" } }))).toBe(400);
    expect(await send("fetch", answer({ hiTypes: ["Prescription","DiagnosticReport"] }))).toBe(400);
    expect(await send("fetch", answer({ careContexts: [] }))).toBe(400);
    expect(await send("fetch", answer({ dataEraseAt: new Date(Date.now() + 172800000).toISOString() }))).toBe(400);
    expect(await send("fetch", answer({ consentManager: { id: "other" } }))).toBe(400);
    expect(await send("fetch", answer({ createdAt: new Date(0).toISOString() }))).toBe(400);
    expect(await send("fetch", answer({ lastUpdated: new Date(Date.now() + 3600000).toISOString() }))).toBe(400);
    for (const mismatch of [{ dataEraseAt: new Date(0).toISOString() }, { frequency: { unit: "HOUR", value: 1, repeats: 2 } }])
      expect(await send("fetch", answer({ permission: { ...requestScope!.permission, ...mismatch } }))).toBe(400);
    const early = new Date(Date.now() + 3600000);
    const valid = answer({ dataEraseAt: early.toISOString(),
      permission: { ...requestScope!.permission, dataEraseAt: early.toISOString() } });
    expect(await send("fetch", valid)).toBe(200);
    expect(await send("fetch", valid)).toBe(200);
    expect(await status()).toMatchObject({ fetchStatus: "more" });
    await identity(ctx, fetchConsent);
    expect(fetchedId).not.toBe(first);
    expect(await send("fetch", valid)).toBe(400);
    const last = answer();
    expect(await send("fetch", last)).toBe(200);
    expect(await db.abdmSession.findUnique({ where: { id: record.id } })).toMatchObject({
      hiuErase: early, hiuRequestedErase: new Date(requestScope!.permission.dataEraseAt) });
    expect(await status()).toMatchObject({ fetchStatus: "unverified" });
    await expect(identity(ctx, fetchConsent)).rejects.toThrow();
    const hipRequest = randomUUID();
    const provider = (n: object, inbound: string = hipRequest, hip = "hip", auth = authorization) =>
      hipNotice(new Request("https://example.org", { method: "POST", headers: { authorization: auth,
        "request-id": inbound, "x-hip-id": hip, "content-type": "application/json", timestamp: new Date().toISOString() },
        body: JSON.stringify({ notification: n }) })).then(res => res.status);
    const hipGrant = { status: "GRANTED", consentId: fetchedId, signature: "dGVzdA==", grantAcknowledgement: false,
      consentDetail: { ...requestScope!, consentId: fetchedId, schemaVersion: "v3", consentManager: { id: "sbx" },
        createdAt: new Date().toISOString(), hip: { id: "hip", name: "Test HIP" }, hiu: { id: "hiu", name: "Test HIU" } } };
    expect(await provider(hipGrant)).toBe(503);
    vi.stubEnv("ABDM_HIP_NOTICE_ENABLED", "true");
    expect(await provider(hipGrant, hipRequest, "hip", "invalid")).toBe(401);
    expect(await provider(hipGrant, hipRequest, "other")).toBe(400);
    expect(await provider({ ...hipGrant, consentId: randomUUID() })).toBe(400);
    expect(await provider({ ...hipGrant, signature: null })).toBe(400);
    for (const change of [{ patient: { id: "wrong@sbx" } }, { careContexts: [] }, { hiTypes: ["DiagnosticReport"] },
      { permission: { ...requestScope!.permission, dataEraseAt: new Date(0).toISOString() } }])
      expect(await provider({ ...hipGrant, consentDetail: { ...hipGrant.consentDetail, ...change } })).toBe(400);
    expect(providerAcks).toHaveLength(0);
    failAck = true;
    expect(await provider(hipGrant)).toBe(503);
    failAck = false;
    expect(await provider(hipGrant)).toBe(200);
    expect(await provider(hipGrant)).toBe(200);
    expect(providerAcks).toHaveLength(2);
    expect(providerAcks[0]).toEqual(providerAcks[1]);
    expect(providerAcks[0].body).toEqual({ acknowledgement: { status: "OK", consentId: fetchedId },
      response: { requestId: hipRequest } });
    expect(await status()).toMatchObject({ fetchStatus: "unverified" });
    const pendingGrant = randomUUID();
    const shorter = new Date(Date.now() + 1800000);
    const limited = { ...hipGrant, consentDetail: { ...hipGrant.consentDetail,
      permission: { ...requestScope!.permission, dataEraseAt: shorter.toISOString() } } };
    failAck = true;
    expect(await provider(limited, pendingGrant)).toBe(503);
    failAck = false;
    expect(await db.abdmSession.findUnique({ where: { id: record.id } })).toMatchObject({
      hiuErase: shorter, hiuRequestedErase: new Date(requestScope!.permission.dataEraseAt) });
    const terminal = stop === "EXPIRED" ? "EXPIRED" : "REVOKED";
    if (stop !== "HIU") {
      const stopped = { status: terminal, consentId: fetchedId };
      expect(await provider(stopped)).toBe(400);
      expect(await provider({ ...stopped, consentId: randomUUID() }, randomUUID())).toBe(400);
      const stopId = randomUUID();
      failAck = true;
      expect(await provider(stopped, stopId)).toBe(503);
      expect(await status()).toMatchObject({ hiuStatus: terminal, fetchStatus: null });
      expect(await readReceipt()).toEqual({ hiuSecret: null });
      failAck = false;
      expect(await provider(stopped, stopId)).toBe(200);
      expect(await provider(hipGrant, randomUUID())).toBe(400);
    }
    expect(await send("notify", { notification: { ...notice, status: terminal } })).toBe(200);
    const beforeReplay = providerAcks.length;
    expect(await provider(limited, pendingGrant)).toBe(400);
    expect(await provider(hipGrant)).toBe(200);
    expect(providerAcks).toHaveLength(beforeReplay);
    expect(await send("fetch", last)).toBe(400);
    expect(await status()).toMatchObject({ fetchStatus: null });
    expect(ackIds).toHaveLength(5);
    expect(await readReceipt()).toEqual({ hiuSecret: null });
    expect(await send("notify", grant)).toBe(400);
    expect(await replay()).toBe(200);
    expect(ackIds).toHaveLength(5);
    expect(await send("status", requested)).toBe(200);
    expect(await status()).toMatchObject({ hiuStatus: terminal });
    await expect(identity(ctx, poll)).rejects.toThrow();
    await db.abdmSession.update({ where: { id: record.id }, data: { hiuErase: new Date(0) } });
    expect((await clearExpiredAbdmSecrets(new Date()))[3].count).toBe(1);
    expect(await db.abdmSession.findUnique({ where: { id: record.id } })).toMatchObject({ hiuSecret: null, hiuLookup: null });
    await expect(identity(ctx, link)).rejects.toThrow();
    await db.abdmSession.update({ where: { id: record.id }, data: { linkExpires: new Date(0) } });
    expect((await clearExpiredAbdmSecrets(new Date()))[1].count).toBe(1);
    expect((await clearExpiredAbdmSecrets(new Date()))[1].count).toBe(0);
    expect(await status()).toMatchObject({ linked: true, linkStatus: "expired" });
    expect(await db.abdmSession.findUniqueOrThrow({ where: { id: record.id } }))
      .toMatchObject({ linkReceipt: null, linkRequest: null, linkSecret: null });
    expect(await post()).toBe(400);
  }
  await identity(ctx, { ...base, action: "unlink", confirmed: true });
  expect(await post()).toBe(400);
  expect(await db.abdmSession.findUniqueOrThrow({ where: { id: record.id } })).toMatchObject({ linkSecret: null, linkRequest: null, contextRequest: null, contextReceipt: null });
});
