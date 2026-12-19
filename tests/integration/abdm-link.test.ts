import { POST as receiveCare } from "@/app/api/v3/link/on_carecontext/route";
import { generateKeyPairSync, randomUUID, sign } from "node:crypto";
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

it.each([true, false])("binds signed callbacks, success=%s, to a pending verified link", async success => {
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
  await identity(ctx, { ...base, action: "verify", otp: "123456", challenge: sent.challenge });
  let requestId = "";
  vi.stubGlobal("fetch", async (url: string, opts: RequestInit) => {
    if (url.endsWith("/sessions")) return Response.json({ accessToken: "test" });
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
    vi.stubGlobal("fetch", async (url: string, opts: RequestInit) => {
      if (url.endsWith("/sessions")) return Response.json({ accessToken: "test" });
      expect(url).toBe("https://dev.abdm.gov.in/api/hiecm/hip/v3/link/carecontext");
      const headers = new Headers(opts.headers);
      careId = headers.get("request-id")!;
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
  expect(await db.abdmSession.findUniqueOrThrow({ where: { id: record.id } })).toMatchObject({ linkSecret: null, linkRequest: null });
});
