import { sessionToken } from "./session";
import "server-only";
import { constants, createPublicKey, publicEncrypt, randomUUID } from "node:crypto";
import { z } from "zod";
import { sandboxAddressName } from "@/lib/abha";
import { abha, gateway, sandbox, type Scope } from "./config";

export class IncorrectRecoveryCode extends Error {}
// ABDM's edge firewall answers 403 with an HTML page before the application reads any credential.
export class FirewallBlocked extends Error {}
const required = z.string().trim().min(1);
const token = z.object({ token: required, expiresIn: z.number().positive() });
const account = z.object({ ABHANumber: required, name: required, status: required });
export const methodSchema = z.enum(["mobile", "abha-number", "abha-address", "abha-number-aadhaar", "abha-address-aadhaar"]);
export type Method = z.infer<typeof methodSchema>;
const active = z.string().transform(s => s.toUpperCase()).pipe(z.literal("ACTIVE"));
function sameName(a: string, b: string) {
  const normalize = (value: string) => value.trim().replace(/\s+/g, " ").toLowerCase();
  return normalize(a) === normalize(b);
}

function encryptionOptions(cert: { publicKey: string; encryptionAlgorithm: string }) {
  const algorithm = /^RSA\/ECB\/OAEPWithSHA-(1|256)AndMGF1Padding$/i.exec(cert.encryptionAlgorithm);
  if (!algorithm) throw new Error("Unsupported certificate algorithm");
  const key = createPublicKey({ key: Buffer.from(cert.publicKey, "base64"), format: "der", type: "spki" });
  if (key.asymmetricKeyType !== "rsa" || (key.asymmetricKeyDetails?.modulusLength ?? 0) < 2048) throw new Error("Invalid key");
  return { key, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha" + algorithm[1] };
}

export function encryptForAbha(cert: { publicKey: string; encryptionAlgorithm: string }, value: string) {
  return publicEncrypt(encryptionOptions(cert), Buffer.from(value)).toString("base64");
}

// Tokens live only for this operation. Never cache a patient's token across requests.
export async function mobileLogin(owner: Scope, correlation: string, method: Method = "mobile") {
  const config = sandbox(owner);
  if (!config) throw new Error("Sandbox disabled");
  async function request(url: string, headers: Record<string,string>, body?: unknown, requestId: string = randomUUID()) {
    const response = await fetch(url, {
      method: body ? "POST" : "GET", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000),
      headers: { "REQUEST-ID": requestId, TIMESTAMP: new Date().toISOString(), "Content-Type": "application/json", ...headers },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!response.ok) {
      if (response.status === 403 && response.headers.get("content-type")?.toLowerCase().startsWith("text/html")) throw new FirewallBlocked();
      if (url.endsWith("/enrollment/enrol/abha-address") && [400,409].includes(response.status)) {
        const error = await response.json().catch(() => null);
        if (/address (?:is )?already (?:exists|taken|in use)/i.test(String(error?.message ?? error?.abhaAddress ?? "")))
          return { taken: true };
      }
      if (response.status === 400 && url.endsWith("/profile/login/verify")) {
        const error = await response.json().catch(() => null);
        if (typeof error?.otpValue === "string" && /^(invalid otp|otp is invalid|incorrect otp)[.!]?$/i.test(error.otpValue.trim()))
          throw new IncorrectRecoveryCode();
      }
      throw new Error("ABDM request failed");
    }
    return response.json() as Promise<unknown>;
  }
  const started = Date.now();
  const session = sessionToken(
    await request(gateway + "/api/hiecm/gateway/v3/sessions", { "X-CM-ID": "sbx" },
      { clientId: config.clientId, clientSecret: config.clientSecret, grantType: "client_credentials" }), started);
  const aadhaar = method.endsWith("-aadhaar");
  const address = method.startsWith("abha-address");
  const authMethod = aadhaar ? "AADHAAR_OTP" : "MOBILE_OTP";
  const loginHint = address ? "abha-address" : method === "mobile" ? "mobile" : "abha-number";
  const scope = [address ? "abha-address-login" : "abha-login", aadhaar ? "aadhaar-verify" : "mobile-verify"];
  const loginPath = address ? "phr/web/login/abha/" : "profile/login/";

  function profile(path: string, body?: unknown, extra = {}, id?: string) {

    return request(abha + "/abha/api/v3/" + path, { Authorization: "Bearer " + session(), ...extra }, body, id);
  }
  const cert = z.object({ publicKey: required, encryptionAlgorithm: required }).parse(await profile("profile/public/certificate"));
  encryptionOptions(cert);
  return {
    async findByMobile(mobile: string) {
      const raw = await profile("profile/account/abha/search", {
        scope: ["search-abha"], mobile: encryptForAbha(cert, mobile),
      }, {}, correlation);
      const search = z.array(z.object({ txnId: required, ABHA: z.array(z.object({
        index: z.number().int().nonnegative(), ABHANumber: required, name: required,
        authMethods: z.array(z.string()).optional(),
      })).max(50) })).max(1).parse(raw)[0];
      if (!search || !search.ABHA.length) return null;
      const choices = search.ABHA.filter(a => !a.authMethods || a.authMethods.includes("MOBILE_OTP")).map(a => {
        const mask = a.ABHANumber.replaceAll("-", "").toLowerCase().replaceAll("*", "x");
        if (!/^[x0-9]{12}\d{2}$/.test(mask)) throw Error("Invalid mask");
        return { index: a.index, mask, name: a.name };
      });
      if (!choices.length || new Set(choices.map(c => c.index)).size !== choices.length) throw Error("Unavailable");
      return { txnId: search.txnId, choices };
    },
    async selectMobile(txnId: string, index: number) {
      const raw = await profile("profile/login/request/otp", {
        loginHint: "index", loginId: encryptForAbha(cert, String(index)), otpSystem: "abdm",
        scope: ["abha-login", "search-abha", "mobile-verify"], txnId,
      }, {}, correlation);
      return z.object({ txnId: required }).parse(raw).txnId;
    },
    async recoverMobile(txnId: string, code: string, mask: string, localName: string) {
      const raw = await profile("profile/login/verify", {
        scope: ["abha-login", "mobile-verify"],
        authData: { authMethods: ["otp"], otp: { txnId, otpValue: encryptForAbha(cert, code) } },
      }, {}, correlation);
      const verified = token.extend({ authResult: required, accounts: z.array(account) }).parse(raw);
      if (verified.authResult.toLowerCase() !== "success") throw Error("OTP rejected");
      const record = z.object({ ABHANumber: required, name: required, status: active,
        dayOfBirth: z.coerce.string().nullish(), monthOfBirth: z.coerce.string().nullish(),
        yearOfBirth: z.coerce.string().nullish(), gender: z.string().nullish(),
        mobile: z.string().nullish(), address: z.string().nullish(), email: z.string().nullish(),
        stateName: z.string().nullish(), districtName: z.string().nullish(), subdistrictName: z.string().nullish(),
        profilePhoto: z.string().nullish(), kycPhoto: z.string().nullish(),
        preferredAbhaAddress: z.string().nullish() }).parse(await profile("profile/account", undefined,
          { "X-token": "Bearer " + verified.token }));
      const number = record.ABHANumber.replaceAll("-", "");
      const matches = (m: string) => /^[x0-9]{12}\d{2}$/.test(m) && [...m].every((c,i) => c === "x" || c === number[i]);
      if (!/^\d{14}$/.test(number) || !matches(mask) || !sameName(record.name, localName) ||
          verified.accounts.filter(a => a.status.toLowerCase() === "active" && sameName(a.name, localName) &&
            matches(a.ABHANumber.replaceAll("-", "").toLowerCase().replaceAll("*","x"))).length !== 1)
        throw Error("Profile mismatch");
      const address = record.preferredAbhaAddress?.toLowerCase() ?? "";
      const photo = record.profilePhoto || record.kycPhoto || "";
      const image = photo.length <= 400000 && /^(?:\/9j\/|iVBORw0KGgo)[a-zA-Z0-9+/]*={0,2}$/.test(photo)
        ? "data:image/" + (photo.startsWith("/") ? "jpeg" : "png") + ";base64," + photo : "";
      return { number, address: /^[a-z0-9._-]{1,64}@sbx$/.test(address) ? address : "",
        name: record.name, gender: record.gender ?? "", image,
        birth: [record.yearOfBirth,record.monthOfBirth,record.dayOfBirth].filter(Boolean).join("-"),
        contact: { mobile: record.mobile ?? "", email: record.email ?? "", address: record.address ?? "",
          state: record.stateName ?? "", district: record.districtName ?? "", city: "" } };

    },
    async enrolOtp(identifier: string, txnId?: string) {
      const result = await profile("enrollment/request/otp", {
        ...(txnId ? { txnId } : {}), scope: txnId ? ["abha-enrol", "mobile-verify"] : ["abha-enrol"],
        loginHint: txnId ? "mobile" : "aadhaar", otpSystem: txnId ? "abdm" : "aadhaar",
        loginId: encryptForAbha(cert, identifier),
      });
      return z.object({ txnId: required }).parse(result).txnId;
    },
    async enrol(txnId: string, otp: string, mobile: string, name: string) {
      const data = await profile("enrollment/enrol/byAadhaar", {
        authData: { authMethods: ["otp"], otp: { txnId, otpValue: encryptForAbha(cert, otp), mobile } },
        consent: { code: "abha-enrollment", version: "1.4" },
      });
      const result = z.object({ txnId: required, isNew: z.boolean(), tokens: token,
        ABHAProfile: z.object({ ABHANumber: required, abhaStatus: active, firstName: required,
          middleName: z.string().nullish(), lastName: z.string().nullish() }) }).parse(data);
      const p = result.ABHAProfile;
      const number = p.ABHANumber.replaceAll("-", "");
      if (!/^\d{14}$/.test(number) || !sameName([p.firstName,p.middleName,p.lastName].filter(Boolean).join(" "), name))
        throw new Error("Unexpected profile");
      return { number, isNew: result.isNew, txnId: result.txnId };
    },
    async verifyEnrolMobile(txnId: string, otp: string) {
      const data = await profile("enrollment/auth/byAbdm", {
        scope: ["abha-enrol", "mobile-verify"],
        authData: { authMethods: ["otp"], otp: { txnId, otpValue: encryptForAbha(cert, otp) } },
      });
      return z.object({ authResult: z.literal("success"), txnId: required.optional() }).parse(data).txnId ?? txnId;
    },
    async suggestions(txnId: string) {
      const data = await profile("enrollment/enrol/suggestion", undefined, { TRANSACTION_ID: txnId });
      const result = z.object({ txnId: required, abhaAddressList: z.array(required).max(100) }).parse(data);
      const choices = result.abhaAddressList.map(a => sandboxAddressName.safeParse(a.replace(/@sbx$/i, "")))
        .flatMap(v => v.success ? [v.data] : []);
      return { txnId: result.txnId, choices: [...new Set(choices)].slice(0, 10) };
    },
    async chooseAddress(txnId: string, choice: string, number: string) {
      const local = sandboxAddressName.parse(choice);
      const data = await profile("enrollment/enrol/abha-address", { txnId, abhaAddress: local, preferred: 1 });
      if (z.object({ taken: z.literal(true) }).safeParse(data).success) return false;
      const confirmed = z.object({ txnId: required, healthIdNumber: required.optional(),
        preferredAbhaAddress: required.optional(), abhaAddress: required.optional(), preferred: z.literal(1).optional() }).parse(data);
      if (confirmed.txnId !== txnId || (confirmed.healthIdNumber && confirmed.healthIdNumber.replaceAll("-", "") !== number)
          || (!confirmed.preferredAbhaAddress && confirmed.preferred !== 1)
          || (confirmed.preferredAbhaAddress ?? confirmed.abhaAddress)?.toLowerCase().replace(/@sbx$/, "") !== local)
        throw Error("Address unconfirmed");
      return true;
    },
    async send(identifier: string) {
      if (address) {
        const search = await profile(loginPath + "search", { abhaAddress: identifier.split("@")[0] });
        const found = z.object({ abhaAddress: required, status: active, authMethods: z.array(required),
          blockedAuthMethods: z.array(required).optional() }).parse(search);
        if (found.abhaAddress.toLowerCase() !== identifier || !found.authMethods.includes(authMethod)
          || found.blockedAuthMethods?.includes(authMethod)) throw new Error("Selected verification unavailable");
      }
      const result = await profile(loginPath + "request/otp", {
        scope, loginHint, loginId: encryptForAbha(cert, identifier), otpSystem: aadhaar ? "aadhaar" : "abdm",
      }, {}, correlation);
      return z.object({ txnId: required }).parse(result).txnId;
    },
    async confirm(txnId: string, otp: string, number: string, localName: string, abhaAddress = "") {
      const result = await profile(loginPath + "verify", {
        scope, authData: { authMethods: ["otp"], otp: { txnId, otpValue: encryptForAbha(cert, otp) } },
      }, {}, correlation);
      if (z.object({ authResult: required }).parse(result).authResult.toLowerCase() !== "success") throw new Error("OTP rejected");
      if (address) {
        const user = z.object({ abhaAddress: required, fullName: required, abhaNumber: required, status: active });
        const verified = z.object({ tokens: token, users: z.array(user) }).parse(result);
        const matches = (u: z.infer<typeof user>) => u.abhaAddress.toLowerCase() === abhaAddress
          && u.abhaNumber.replaceAll("-", "") === number && sameName(u.fullName, localName);
        if (!verified.users.some(matches)) throw new Error("Account mismatch");
        const record = await profile("phr/web/login/profile/abha-profile", undefined, { "X-token": "Bearer " + verified.tokens.token });
        if (!matches(user.parse(record))) throw new Error("Profile mismatch");
        return;
      }
      let selected = token.parse(result);
      if (method === "mobile") {
        const verified = z.object({ accounts: z.array(account) }).parse(result);
        const match = verified.accounts.find(a => a.ABHANumber.replaceAll("-", "") === number);
        if (match?.status.toLowerCase() !== "active" || !sameName(match.name, localName)) throw new Error("Account mismatch");
        selected = token.parse(await profile(loginPath + "verify/user", { ABHANumber: match.ABHANumber, txnId },
          { "T-token": "Bearer " + selected.token }));
      }
      const record = z.object({ ABHANumber: required, name: required, status: active }).parse(
        await profile("profile/account", undefined, { "X-token": "Bearer " + selected.token }));
      if (record.ABHANumber.replaceAll("-", "") !== number || !sameName(record.name, localName)) throw new Error("Profile mismatch");
    },
  };
}
