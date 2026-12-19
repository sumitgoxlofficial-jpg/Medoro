import { generateKeyPairSync } from "node:crypto";
import { afterEach, expect, it, vi } from "vitest";
import { db } from "@/server/db";
import { command, identity } from "@/server/abdm/identity";
import { ctxFor, makePharmacy, resetDb } from "./helpers";

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

it.each([true, false])("isolates synthetic enrolment and does not silently link a record (new=%s)", async isNew => {
  await resetDb();
  await makePharmacy();
  const ctx = await ctxFor();
  const mobile = "9876543210";
  const { id } = await db.customer.create({ data: { tenantId: ctx.tenantId, phone: mobile, name: "Test" } });
  const base = { product: "pharmacy", id } as const;
  const start = { ...base, action: "enrol", consent: true } as const;
  const facility = "pharmacy:" + ctx.tenantId + ":" + ctx.branchId;
  const aadhaar = "000000000000";
  const number = "12345678901234";
  const publicKey = generateKeyPairSync("rsa", { modulusLength: 2048 }).publicKey.export({ format: "der", type: "spki" }).toString("base64");
  const operations: string[] = [];
  const fetcher = vi.fn(async (url: string, init: RequestInit) => {
    if (url.endsWith("/sessions")) return Response.json({ accessToken: "gateway", expiresIn: 60 });
    if (url.endsWith("/certificate")) return Response.json({ publicKey, encryptionAlgorithm: "RSA/ECB/OAEPWithSHA-1AndMGF1Padding" });
    const data = JSON.parse(String(init.body));
    operations.push(url.split("/enrollment/")[1]);
    if (url.endsWith("/request/otp")) {
      expect(data.loginId).not.toBe(aadhaar);
      expect(data.loginId).not.toBe(mobile);
      if (data.loginHint === "mobile") {
        expect(data.txnId).toBe("created");
        expect(data.scope).toEqual(["abha-enrol","mobile-verify"]);
        return Response.json({ txnId: "second" });
      }
      expect(data.txnId).toBeUndefined();
      expect(data.otpSystem).toBe("aadhaar");
      return Response.json({ txnId: "first" });
    }
    expect(data.authData.otp.otpValue).not.toBe("123456");
    if (url.endsWith("/byAbdm")) {
      expect(data.authData.otp.txnId).toBe("second");
      return Response.json({ authResult: "success" });
    }
    expect(data.consent).toEqual({ code: "abha-enrollment", version: "1.4" });
    expect(data.authData.otp.txnId).toBe("first");
    return Response.json({ txnId: "created", isNew, ABHAProfile: { ABHANumber: number, firstName: "Test", abhaStatus: "ACTIVE" },
      tokens: { token: "never-release", expiresIn: 60 } });
  });
  vi.stubGlobal("fetch", fetcher);
  for (const [k,v] of Object.entries({ ABDM_ENABLED: "true", ABDM_SANDBOX_SERVICE: "true", ABDM_ENVIRONMENT: "sandbox",
    ABDM_SANDBOX_KEY: "ab".repeat(32), ABDM_PHARMACY_CLIENT_ID: "test", ABDM_PHARMACY_CLIENT_SECRET: "secret",
    ABDM_SANDBOX_FACILITIES: facility })) vi.stubEnv(k,v);
  expect(command.safeParse({ ...start, consent: false }).success).toBe(false);
  expect(command.safeParse({ ...start, aadhaar }).success).toBe(false);
  await expect(identity(ctx,start)).rejects.toThrow();
  expect(fetcher).not.toHaveBeenCalled();
  vi.stubEnv("ABDM_TEST_ENROLMENTS", JSON.stringify({ [facility + ":" + id]: { name: "Test", mobile, aadhaar, verifyMobile: true } }));
  expect(await identity(ctx, { ...base, action: "status" })).toMatchObject({ canEnrol: true });
  const sent = await identity(ctx,command.parse(start));
  if (!("challenge" in sent) || !sent.challenge) throw Error("No challenge");
  const confirm = { ...base, action: "enrol-confirm", challenge: sent.challenge, otp: "123456" } as const;
  await expect(identity({ ...ctx, sessionId: "wrong" }, confirm)).rejects.toThrow();
  let result = await identity(ctx, confirm);
  await expect(identity(ctx, confirm)).rejects.toThrow();
  if (isNew) {
    if (!("challenge" in result) || !result.challenge) throw Error("Missing mobile verification");
    result = await identity(ctx, { ...confirm, challenge: result.challenge });
  }
  expect(result).toEqual({ enrolled: { number, isNew } });
  expect(operations).toEqual(["request/otp","enrol/byAadhaar", ...(isNew ? ["request/otp","auth/byAbdm"] : [])]);
  expect(await db.abdmSession.findFirstOrThrow()).toMatchObject({ sealed: null, binding: null, status: isNew ? "created" : "existing" });
});
