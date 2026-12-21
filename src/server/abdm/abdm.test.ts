import { randomInt, generateKeyPairSync, privateDecrypt, randomBytes, randomUUID } from "node:crypto";
import { afterEach, expect, it, vi } from "vitest";
import { configuration, sandbox } from "./config";
import { mobileLogin, encryptForAbha } from "./gateway";
import { consentRequestDraft, permitsView, prescriptionDraft } from "./exchange";
import { open, seal } from "./vault";
import { command } from "./identity";

const scope = { product: "pharmacy", tenantId: "tenant", facilityId: "branch" } as const;
const key = randomBytes(32);
const pair = generateKeyPairSync("rsa", { modulusLength: 2048 });
const certificate = { publicKey: pair.publicKey.export({ format: "der", type: "spki" }).toString("base64"), encryptionAlgorithm: "RSA/ECB/OAEPWithSHA-1AndMGF1Padding" };
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

it("rejects production, missing product credentials, unapproved hosts and facilities", () => {
  const env = { ABDM_ENABLED: "true", ABDM_ENVIRONMENT: "sandbox", ABDM_SANDBOX_KEY: key.toString("hex"), ABDM_PHARMACY_CLIENT_ID: "test", ABDM_PHARMACY_CLIENT_SECRET: "test" };
  expect(configuration("pharmacy", env).enabled).toBe(true);
  expect(configuration("hospital", env).enabled).toBe(false);
  expect(configuration("pharmacy", { ...env, ABDM_ENVIRONMENT: "production" }).enabled).toBe(false);
  expect(configuration("pharmacy", { ...env, ABDM_ABHA_BASE_URL: "https://example.org" }).enabled).toBe(false);
  for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
  vi.stubEnv("ABDM_SANDBOX_FACILITIES", "pharmacy:other:branch");
  expect(sandbox(scope)).toBeNull();
});

it("rejects spoofed ownership, absent consent, malformed OTP and verification flags", () => {
  const send = { id: "id", action: "send", product: "hospital", number: "12-3456-7890-1234", consent: true };
  expect(command.safeParse(send).success).toBe(true);
  for (const change of [{ tenantId: "other" }, { consent: false }, { number: "" }, { verified: true }, { number: "0".repeat(12) }])
    expect(command.safeParse({ ...send, ...change }).success).toBe(false);
  expect(command.safeParse({ id: "id", product: "hospital", action: "verify", challenge: randomUUID(), otp: "123" }).success).toBe(false);
});

it("authenticates ciphertext against its context and rejects unsupported transport padding", () => {
  const data = seal(key, "tenant-a", "sensitive");
  expect(open(key, "tenant-a", data)).toBe("sensitive");
  expect(() => open(key, "tenant-b", data)).toThrow();
  expect(() => open(randomBytes(32), "tenant-a", data)).toThrow();
  expect(() => encryptForAbha({ ...certificate, encryptionAlgorithm: "none" }, "test")).toThrow();
});

it("performs the v3 mobile contract without leaking OTP, other accounts or credentials", async () => {
  vi.stubEnv("ABDM_ENABLED", "true").stubEnv("ABDM_ENVIRONMENT", "sandbox").stubEnv("ABDM_SANDBOX_FACILITIES", "pharmacy:tenant:branch")
    .stubEnv("ABDM_SANDBOX_KEY", key.toString("hex")).stubEnv("ABDM_PHARMACY_CLIENT_ID", "client").stubEnv("ABDM_PHARMACY_CLIENT_SECRET", "secret");
  const transientCode = String(randomInt(100000, 1000000));
  const number = "12345678901234";
  const responses = [
    { accessToken: "gateway", expiresIn: 60 }, certificate, { txnId: "txn" },
    { authResult: "success", token: "temporary", expiresIn: 60, accounts: [{ name: "Test", status: "ACTIVE", ABHANumber: number }] },
    { token: "selected", expiresIn: 60 }, { ABHANumber: number, name: "Test", status: "ACTIVE" },
    { authResult: "success", token: "temporary", expiresIn: 60, accounts: [] },
  ];
  const fetcher = vi.fn<(_url: string, _init: RequestInit) => Promise<Response>>(async () => Response.json(responses.shift()));
  vi.stubGlobal("fetch", fetcher);
  const client = await mobileLogin(scope, randomUUID());
  expect(await client.send("9876543210")).toBe("txn");
  await client.confirm("txn", transientCode, number, "Test");
  await expect(client.confirm("txn", transientCode, number, "Test")).rejects.toThrow("Account mismatch");
  const calls = fetcher.mock.calls;
  expect(calls[0][0]).toBe("https://dev.abdm.gov.in/api/hiecm/gateway/v3/sessions");
  expect(calls[0][1].redirect).toBe("error");
  expect(JSON.stringify(calls.slice(1))).not.toContain("secret");
  expect(calls[4][1].headers).toMatchObject({ "T-token": "Bearer temporary" });
  expect(calls[5][1].headers).toMatchObject({ "X-token": "Bearer selected" });
  const otp = JSON.parse(String(calls[3][1].body)).authData.otp.otpValue;
  expect(privateDecrypt(pair.privateKey, Buffer.from(otp, "base64")).toString()).toBe(transientCode);
});

it("requires a current scoped grant for every record", () => {
  const record = { ...scope, patientId: "p", hiu: "u", hip: "h", purpose: "CAREMGT", careContext: "one", hiType: "Prescription", occurredAt: "2025-02-01T00:00:00Z" };
  const grant = { ...record, artefactId: "grant", status: "GRANTED", revokedAt: null, accessMode: "VIEW",
    from: "2025-01-01T00:00:00Z", to: record.occurredAt, validFrom: record.occurredAt,
    expiresAt: "2025-03-05T00:00:00Z", eraseAt: "2025-03-01T00:00:00Z", careContexts: ["one"], hiTypes: ["Prescription"] };
  const now = Date.parse(record.occurredAt);
  expect(permitsView(grant, record, now)).toBe(true);
  for (const k of Object.keys(record)) expect(permitsView(grant, { ...record, [k]: "other" }, now)).toBe(false);
  for (const patch of [{ revokedAt: record.occurredAt }, { status: "DENIED" }, { expiresAt: record.occurredAt }, { eraseAt: record.occurredAt }])
    expect(permitsView({ ...grant, ...patch }, record, now)).toBe(false);
});

it("builds stable care context references and closed FHIR document references only for signed HMS prescriptions", () => {
  const owner = { tenantId: "t", patientId: "p", facilityId: "h" };
  const rx = { ...owner, hospitalId: "h", id: "rx", rxNo: "R1", version: 1, source: "hms", isSigned: true,
    signedAt: new Date(), status: "signed", cancelledAt: null, supersededById: null,
    patient: { tenantId: "t", id: "p", fullName: "Patient", uhid: "U1" },
    doctor: { tenantId: "t", fullName: "Doctor", registrationNo: "R" },
    lines: [{ tenantId: "t", prescriptionId: "rx", medicineName: "Test", dosage: "one", frequency: "daily", durationDays: 1, instructions: null }] };
  const draft = prescriptionDraft(key, owner, rx);
  expect(draft.context).toBe(prescriptionDraft(key, owner, rx).context);
  expect(draft.bundle.entry[0].resource.resourceType).toBe("Composition");
  const resources = draft.bundle.entry.map(e => e.resource);
  expect(resources.map(r => r.meta.profile[0].split("/").pop()))
    .toEqual(["PrescriptionRecord", "Patient", "Practitioner", "MedicationRequest"]);
  expect(resources[1]).toMatchObject({ identifier: [{ type: { coding: [{ code: "MR" }] } }] });
  expect(resources[2]).toMatchObject({ identifier: [{ type: { coding: [{ code: "MD" }] } }] });
  const unsafe = prescriptionDraft(key, owner, { ...rx,
    lines: [{ ...rx.lines[0], instructions: "Before <food> & water" }] });
  for (const [index, entry] of unsafe.bundle.entry.entries()) {
    expect(entry.resource.text.div).toMatch(/^<div xmlns="http:\/\/www.w3.org\/1999\/xhtml">/);
    if (index === 0 || index === 3) expect(entry.resource.text.div).toContain("Before &lt;food&gt; &amp; water");
  }
  const urls = draft.bundle.entry.map(e => e.fullUrl);
  for (const [, ref] of JSON.stringify(draft.bundle).matchAll(/"reference":"([^"]+)"/g)) expect(urls).toContain(ref);
  for (const patch of [{ status: "draft" }, { tenantId: "other" }, { lines: [] }, { source: "manual" }, { isSigned: false }])
    expect(() => prescriptionDraft(key, owner, { ...rx, ...patch })).toThrow();
});

it.each(["abha-number", "abha-address", "abha-number-aadhaar", "abha-address-aadhaar"] as const)("uses the %s login profile and rejects unsuccessful OTP results", async method => {
  vi.stubEnv("ABDM_ENABLED", "true").stubEnv("ABDM_ENVIRONMENT", "sandbox").stubEnv("ABDM_SANDBOX_FACILITIES", "pharmacy:tenant:branch")
    .stubEnv("ABDM_SANDBOX_KEY", key.toString("hex")).stubEnv("ABDM_PHARMACY_CLIENT_ID", "client").stubEnv("ABDM_PHARMACY_CLIENT_SECRET", "secret");
  const transientCode = String(randomInt(100000, 1000000));
  const number = "12345678901234", address = "test@sbx";
  const user = { abhaNumber: number, abhaAddress: address, fullName: "Test", status: "ACTIVE" };
  const token = { token: "user", expiresIn: 60 };
  const responses: unknown[] = [{ accessToken: "gateway", expiresIn: 60 }, certificate];
  const aadhaar = method.endsWith("-aadhaar");
  const byAddress = method.startsWith("abha-address");
  if (byAddress) responses.push({ ...user, authMethods: [aadhaar ? "AADHAAR_OTP" : "MOBILE_OTP"] });
  responses.push({ txnId: "txn" }, { authResult: "failed" });
  if (byAddress) responses.push({ authResult: "success", tokens: token, users: [user] }, user);
  else responses.push({ authResult: "success", ...token }, { ABHANumber: number, status: "ACTIVE", name: "Test" });
  const fetcher = vi.fn<(_url: string, _init: RequestInit) => Promise<Response>>(async () => Response.json(responses.shift()));
  vi.stubGlobal("fetch", fetcher);
  const client = await mobileLogin(scope, randomUUID(), method);
  await client.send(byAddress ? address : number);
  const expectedScope = [byAddress ? "abha-address-login" : "abha-login", aadhaar ? "aadhaar-verify" : "mobile-verify"];
  const sent = JSON.parse(String(fetcher.mock.calls.at(-1)?.[1].body));
  expect(sent).toMatchObject({ loginHint: byAddress ? "abha-address" : "abha-number",
    scope: expectedScope, otpSystem: aadhaar ? "aadhaar" : "abdm" });
  expect(sent.loginId).not.toBe(byAddress ? address : number);
  await expect(client.confirm("txn", transientCode, number, "Test", address)).rejects.toThrow("OTP rejected");
  await client.confirm("txn", transientCode, number, "Test", address);
  expect(JSON.parse(String(fetcher.mock.calls.at(-2)?.[1].body)).scope).toEqual(expectedScope);
  if (byAddress && aadhaar) {
    responses.push({ ...user, authMethods: ["AADHAAR_OTP"], blockedAuthMethods: ["AADHAAR_OTP"] });
    await expect(client.send(address)).rejects.toThrow("Selected verification unavailable");
    expect(fetcher.mock.calls.at(-1)?.[0]).toMatch(/search$/);
    return;
  }
  expect(fetcher.mock.calls.at(-1)?.[0]).toBe("https://abhasbx.abdm.gov.in/abha/api/v3/" +
    (byAddress ? "phr/web/login/profile/abha-profile" : "profile/account"));
});

it("keeps internal ownership out of consent requests and rejects expired or reversed windows", () => {
  const now = Date.parse("2026-03-01T00:00:00Z");
  const input = { ...scope, patientId: "local-person", address: "test@sbx", hip: "provider", hiu: "consumer",
    requester: { name: "Test", identifier: { type: "test", value: "reference", system: "https://example.org" } },
    purposeUri: "https://example.org/care", patientReference: "external", contexts: ["one", "one"],
    from: "2026-01-01T00:00:00Z", to: "2026-02-01T00:00:00Z", eraseAt: "2026-04-01T00:00:00Z" };
  const draft = consentRequestDraft(input, now);
  expect(draft.body.consent.careContexts).toHaveLength(1);
  expect(JSON.stringify(draft.body)).not.toContain("local-person");
  expect(() => consentRequestDraft({ ...input, from: input.eraseAt }, now)).toThrow();
  expect(() => consentRequestDraft({ ...input, eraseAt: input.to }, now)).toThrow();
});

it("keeps Render production disconnected even when the sandbox switch is accidentally enabled", () => {
  const url = "https://medoro-abdm-sandbox-ab12.onrender.com";
  const env = {
    RENDER: "true", APP_URL: url, RENDER_EXTERNAL_URL: url, ABDM_SANDBOX_SERVICE: "true",
    ABDM_SANDBOX_SEED: "s".repeat(43), ABDM_ENABLED: "true", ABDM_ENVIRONMENT: "sandbox",
    ABDM_PHARMACY_CLIENT_ID: "client", ABDM_PHARMACY_CLIENT_SECRET: "secret",
  };
  const valid = configuration("pharmacy", env);
  expect(valid.enabled).toBe(true);
  expect(valid.key).toMatch(/^[a-f0-9]{64}$/);
  for (const change of [{ APP_URL: "https://medoro.in" }, { RENDER_EXTERNAL_URL: "https://medoro-app.onrender.com" },
    { ABDM_SANDBOX_SERVICE: "false" }, { ABDM_SANDBOX_KEY: "ab".repeat(32) }, { HOST_KEY: env.ABDM_SANDBOX_SEED },
    { ABDM_SANDBOX_SEED: "short" }, { ABDM_ENABLED: "false" }]) {
    expect(configuration("pharmacy", { ...env, ...change }).enabled).toBe(false);
  }
});
