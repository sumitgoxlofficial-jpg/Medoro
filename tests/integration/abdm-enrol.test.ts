import { toHmsCtx } from "@/domain/hms/context";
import { bootstrapHospitalOrg } from "@/domain/hms/org/service";
import { registerPatient } from "@/domain/hms/patient/service";
import { getHmsCtx } from "@/domain/hms/next-context";
import { randomInt, privateDecrypt, generateKeyPairSync } from "node:crypto";
import { afterEach, expect, it, vi } from "vitest";
import { db } from "@/server/db";
import { command, identity } from "@/server/abdm/identity";
import { ctxFor, makePharmacy, resetDb } from "./helpers";

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

vi.mock("@/domain/hms/next-context", () => ({ getHmsCtx: vi.fn() }));
async function participant(product: "hospital" | "pharmacy") {
  await resetDb();
  await makePharmacy();
  const ctx = await ctxFor();
  const mobile = "9876543210";
  let id: string;
  let site = ctx.branchId;
  if (product === "hospital") {
    await db.tenant.update({ where: { id: ctx.tenantId }, data: { product } });
    const owner = toHmsCtx(ctx);
    const { hospital } = await bootstrapHospitalOrg(owner, { orgCode: "ABDM", orgName: "Test hospital",
      firstHospital: { code: "T1", name: "First", bedCapacity: 2 } });
    site = hospital.id;
    id = (await registerPatient(owner, { hospitalId: site, firstName: "Test", lastName: "Patient", phone: mobile, gender: "female" })).id;
    vi.mocked(getHmsCtx).mockResolvedValue(owner);
    vi.stubEnv("HMIS_DATA_FLOWS", JSON.stringify({ "abdm.exchange": { destination: "https://abhasbx.abdm.gov.in",
      purpose: "test", approvedAt: new Date().toISOString(), approvedBy: "test" } }));
  } else {
    id = (await db.customer.create({ data: { tenantId: ctx.tenantId, phone: mobile, name: "Test Patient" } })).id;
  }
  const base = { product, id };
  const facility = product + ":" + ctx.tenantId + ":" + site;
  for (const [k,v] of Object.entries({ ABDM_ENABLED: "true", ABDM_SANDBOX_SERVICE: "true", ABDM_ENVIRONMENT: "sandbox",
    ABDM_SANDBOX_KEY: "ab".repeat(32), ABDM_PHARMACY_CLIENT_ID: "test", ABDM_PHARMACY_CLIENT_SECRET: "secret",
    ABDM_HMS_CLIENT_ID: "test", ABDM_HMS_CLIENT_SECRET: "secret", ABDM_SANDBOX_FACILITIES: facility })) vi.stubEnv(k,v);
  return { ctx, base, id, mobile, facility, site };
}

it.each([["pharmacy",true],["pharmacy",false],["hospital",true],["hospital",false]] as const)(
  "isolates synthetic enrolment in %s without silently linking a record (new=%s)", async (product,isNew) => {
  const { ctx, base, id, mobile, facility } = await participant(product);
  const start = { ...base, action: "enrol", consent: true } as const;
  const aadhaar = "0" + String(randomInt(10000000000, 100000000000));
  const transientCode = String(randomInt(100000, 1000000));
  const number = "12345678901234";
  const publicKey = generateKeyPairSync("rsa", { modulusLength: 2048 }).publicKey.export({ format: "der", type: "spki" }).toString("base64");
  const operations: string[] = [];
  const fetcher = vi.fn(async (url: string, init: RequestInit) => {
    if (url.endsWith("/sessions")) return Response.json({ accessToken: "gateway", expiresIn: 60 });
    if (url.endsWith("/certificate")) return Response.json({ publicKey, encryptionAlgorithm: "RSA/ECB/OAEPWithSHA-1AndMGF1Padding" });
    if (url.endsWith("/enrol/suggestion")) {
      expect(new Headers(init.headers).get("transaction_id")).toBe("verified");
      return Response.json({ txnId: "choice", abhaAddressList: ["test.one@sbx","test_two","third123","wrong@abdm","test_two"] });
    }
    const data = JSON.parse(String(init.body));
    if (url.endsWith("/enrol/abha-address")) {
      expect(data.txnId).toBe("choice");
      expect(data.preferred).toBe(1);
      if (data.abhaAddress === "taken123") return Response.json({ message: "ABHA address already exists" }, { status: 400 });
      return Response.json({ txnId: "choice", healthIdNumber: number, preferredAbhaAddress: "test.one@sbx" });
    }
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
    expect(data.authData.otp.otpValue).not.toBe(transientCode);
    if (url.endsWith("/byAbdm")) {
      expect(data.authData.otp.txnId).toBe("second");
      return Response.json({ authResult: "success", txnId: "verified" });
    }
    expect(data.consent).toEqual({ code: "abha-enrollment", version: "1.4" });
    expect(data.authData.otp.txnId).toBe("first");
    return Response.json({ txnId: "created", isNew, ABHAProfile: { ABHANumber: number, firstName: "Test", lastName: "Patient", abhaStatus: "ACTIVE" },
      tokens: { token: "never-release", expiresIn: 60 } });
  });
  vi.stubGlobal("fetch", fetcher);
  expect(command.safeParse({ ...start, consent: false }).success).toBe(false);
  expect(command.safeParse({ ...start, aadhaar }).success).toBe(false);
  await expect(identity(ctx,start)).rejects.toThrow();
  expect(fetcher).not.toHaveBeenCalled();
  vi.stubEnv("ABDM_TEST_ENROLMENTS", JSON.stringify({ [facility + ":" + id]: { name: "Test Patient", mobile, aadhaar, verifyMobile: true } }));
  expect(await identity(ctx, { ...base, action: "status" })).toMatchObject({ canEnrol: true });
  const sent = await identity(ctx,command.parse(start));
  if (!("challenge" in sent) || !sent.challenge) throw Error("No challenge");
  const confirm = { ...base, action: "enrol-confirm", challenge: sent.challenge, otp: transientCode } as const;
  await expect(identity({ ...ctx, sessionId: "wrong" }, confirm)).rejects.toThrow();
  const resend = async (challenge: string) => {
    const request = { ...base, action: "resend", challenge } as const;
    await expect(identity({ ...ctx, sessionId: "wrong" }, request)).rejects.toThrow();
    expect(await identity(ctx, request)).toMatchObject({ retrySeconds: expect.any(Number) });
    const past = new Date(Date.now() - 61000);
    await db.abdmSession.update({ where: { id: challenge }, data: { updatedAt: past } });
    await db.rateLimit.updateMany({ where: { key: { not: { contains: ":" } } }, data: { windowStart: past } });
    const next = await identity(ctx, request);
    if (!("challenge" in next) || !next.challenge) throw Error("Expected rotated challenge");
    await expect(identity(ctx, { ...confirm, challenge })).rejects.toThrow();
    return next.challenge;
  };
  const first = await resend(sent.challenge);
  const second = await resend(first);
  expect(await identity(ctx, { ...base, action: "resend", challenge: second })).toMatchObject({ stopped: true });
  expect(await identity(ctx, start)).toMatchObject({ stopped: true });
  let result = await identity(ctx, { ...confirm, challenge: second });
  await expect(identity(ctx, confirm)).rejects.toThrow();
  if (isNew) {
    if (!("challenge" in result) || !result.challenge) throw Error("Missing mobile verification");
    const address = await identity(ctx, { ...confirm, challenge: await resend(result.challenge) });
    expect(address).toMatchObject({ choices: ["test.one","test_two","third123"], number });
    if (!("choices" in address) || !address.challenge) throw Error("Missing address challenge");
    const choose = { ...base, challenge: address.challenge, action: "choose-address", local: "test.one", consent: true } as const;
    expect(JSON.stringify(address)).not.toContain("verified");
    expect(command.safeParse({ ...choose, consent: false }).success).toBe(false);
    for (const local of ["a","a..bc","a__bc","bad-abc","_abcd","abcd.","abc@sbx","123456789012345"])
      expect(command.safeParse({ ...choose, local }).success).toBe(false);
    await expect(identity({ ...ctx, sessionId: "other" }, choose)).rejects.toThrow();
    await expect(identity(ctx, { ...confirm, challenge: address.challenge })).rejects.toThrow();
    await expect(identity(ctx, { ...base, action: "resend", challenge: address.challenge })).rejects.toThrow();
    expect(await identity(ctx, { ...choose, local: "taken123" })).toEqual({ taken: true });
    result = await identity(ctx, product === "hospital" ? choose : { ...base, action: "skip-address", challenge: address.challenge });
    if (product === "hospital") expect(result).toMatchObject({ preferredAddress: "test.one@sbx" });
    await expect(identity(ctx, choose)).rejects.toThrow();
  }
  expect(result).toMatchObject({ enrolled: { number, isNew } });
  expect(operations).toEqual(["request/otp","request/otp","request/otp","enrol/byAadhaar", ...(isNew ? ["request/otp","request/otp","auth/byAbdm"] : [])]);
  expect(await db.abdmSession.findFirstOrThrow()).toMatchObject({ sealed: null, binding: null, status: isNew ? "created" : "existing" });
});

it.each(["hospital","pharmacy"] as const)("recovers only the selected mobile account in %s", async product => {
  const { ctx, base, mobile, site } = await participant(product);
  const pair = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const publicKey = pair.publicKey.export({ format: "der", type: "spki" }).toString("base64");
  const decrypt = (v: string) => privateDecrypt(pair.privateKey, Buffer.from(v, "base64")).toString();
  const find = { ...base, action: "find-mobile", consent: true } as const;
  const account = { name: "Test Patient", ABHANumber: "12-3456-7890-1234", status: "ACTIVE" };
  let searches = 0, sends = 0, checks = 0;
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const data = JSON.parse(String(init.body ?? "{}"));
    if (url.endsWith("/sessions")) return Response.json({ accessToken: "gateway", expiresIn: 60 });
    if (url.endsWith("/certificate")) return Response.json({ publicKey, encryptionAlgorithm: "RSA/ECB/OAEPWithSHA-1AndMGF1Padding" });
    if (url.endsWith("/abha/search")) {
      expect(decrypt(data.mobile)).toBe(searches === 5 ? "9876543211" : mobile);
      if (++searches === 1) return Response.json([]);
      if (searches === 2) return Response.json({ txnId: "unexpected" });
      if (searches === 3) return Response.json([{ txnId: "ambiguous", ABHA: [
        { name: "Test", index: 1, ABHANumber: "xx-xxxx-xxxx-xx34" },
        { name: "Tom", index: 2, ABHANumber: "xx-xxxx-xxxx-xx34" },
      ] }]);
      return Response.json([{ txnId: "search", ABHA: [
        { name: "Other", index: 3, ABHANumber: "xx-xxxx-xxxx-xx99" },
        { name: account.name, index: 7, ABHANumber: "xx-xxxx-xxxx-xx34", authMethods: ["MOBILE_OTP"] },
      ] }]);
    }
    if (url.endsWith("/request/otp")) {
      expect(decrypt(data.loginId)).toBe("7");
      expect(data.txnId).toBe("search");
      sends++;
      return Response.json({ txnId: "chosen" });
    }
    if (url.endsWith("/login/verify")) {
      expect(data.authData.otp.txnId).toBe("chosen");
      expect(decrypt(data.authData.otp.otpValue).length).toBe(6);
      checks++;
      if (checks === 2) return Response.json({ otpValue: "Invalid OTP" }, { status: 400 });
      return Response.json({ authResult: "success", accounts: [account], token: "selected", expiresIn: 60 });
    }
    if (url.endsWith("/profile/account")) {
      expect(new Headers(init.headers).get("X-token")).toBe("Bearer selected");
      return Response.json(checks === 1 ? { ...account, ABHANumber: "12-3456-7890-1299" } : { ...account, gender: "F", mobile, yearOfBirth: "1995", districtName: "Test district", preferredAbhaAddress: "test@sbx" });
    }
    throw Error("Unexpected URL");
  });
  expect(command.safeParse({ ...find, mobile }).success).toBe(false);
  expect(await identity(ctx, find)).toEqual({ profiles: [] });
  await expect(identity(ctx, find)).rejects.toThrow();
  expect(await identity(ctx, find)).toEqual({ ambiguous: true });
  for (const attempt of [1,2]) {
    const found = await identity(ctx, find);
    if (!("challenge" in found) || !found.challenge) throw Error("Missing challenge");
    const challenge = found.challenge;
    expect(found).toEqual({ challenge, profiles: [{ initial: "O", suffix: "99" }, { initial: "T", suffix: "34" }] });
    const pick = { ...base, action: "pick-mobile", challenge, position: 1 } as const;
    await expect(identity({ ...ctx, sessionId: "other" }, pick)).rejects.toThrow();
    expect(sends).toBe(attempt - 1);
    expect(await identity(ctx, pick)).toEqual({ challenge });
    await expect(identity(ctx, pick)).rejects.toThrow();
    expect(sends).toBe(attempt);
    const verify = { ...base, action: "verify-mobile", challenge, otp: String(randomInt(100000, 1000000)) } as const;
    if (attempt === 1) await expect(identity(ctx, verify)).rejects.toThrow();
    else {
      const retry = await identity(ctx, verify);
      if (!("retryCode" in retry) || !retry.retryCode) throw Error("Missing retry");
      expect(retry.challenge).not.toBe(challenge);
      await expect(identity(ctx, verify)).rejects.toThrow();
      const corrected = { ...verify, challenge: retry.challenge, otp: String(randomInt(100000,1000000)) };
      const result = await identity(ctx, corrected);
      if (!("review" in result) || !result.review) throw Error("Missing review");
      expect(result.review).toMatchObject({ birth: "1995", gender: "F", contact: { mobile, district: "Test district" } });
      expect(await identity(ctx, { ...base, action: "status" })).toMatchObject({ linked: false });
      await expect(identity(ctx, corrected)).rejects.toThrow();
      const confirm = { ...base, action: "confirm-mobile", challenge: retry.challenge, consent: true,
        contact: { ...result.review.contact, city: "Synthetic City" } } as const;
      expect(command.safeParse({ ...confirm, number: "other" }).success).toBe(false);
      expect(command.safeParse({ ...confirm, consent: false }).success).toBe(false);
      await expect(identity({ ...ctx, sessionId: "another" }, confirm)).rejects.toThrow();
      expect(await identity(ctx, command.parse(confirm))).toEqual({ linked: true });
      await expect(identity(ctx, confirm)).rejects.toThrow();
      const row = await db.abdmSession.findUniqueOrThrow({ where: { id: retry.challenge } });
      expect(row.sealed).not.toContain("Synthetic City");
      expect(row.status).toBe("linked");
    }
    await expect(identity(ctx, verify)).rejects.toThrow();
    expect(checks).toBe(attempt === 1 ? 1 : 3);
    expect(await identity(ctx, { ...base, action: "status" })).toMatchObject({ linked: attempt === 2 });
  }
  // A different local record must never acquire a second link to this verified ABHA.
  await db.rateLimit.deleteMany();
  const other = product === "hospital"
    ? await registerPatient(toHmsCtx(ctx), { hospitalId: site, firstName: "Test", lastName: "Patient",
        phone: "9876543211", gender: "female" })
    : await db.customer.create({ data: { tenantId: ctx.tenantId, phone: "9876543211", name: "Test Patient" } });
  const found = await identity(ctx, { ...find, id: other.id });
  if (!("challenge" in found) || !found.challenge) throw Error("Expected search");
  const target = { product, id: other.id, challenge: found.challenge };
  await identity(ctx, { ...target, action: "pick-mobile", position: 1 });
  const duplicate = await identity(ctx, { ...target, action: "verify-mobile", otp: String(randomInt(100000,1000000)) });
  expect(duplicate).toEqual({ duplicate: true, comparison: {
    verifiedName: "Test Patient", suffix: "1234", localInitial: "T", phoneSuffix: "10" } });
  expect(await db.abdmSession.count({ where: { status: "linked" } })).toBe(1);
  expect(await identity(ctx, { product, id: other.id, action: "status" })).toMatchObject({ linked: false });
});
