import "server-only";
import { audit, type Me } from "./auth";
import { refreshKyc } from "./kyc";
import {
  beginConsentFlow,
  digilockerAuthConfig,
  digilockerReadiness,
  finishConsentFlow,
} from "../apisetu-digilocker";
import {
  isoDob,
  matchAadhaarIdentity,
  namesMatch,
  parseEAadhaar as parseFullEAadhaar,
  type EAadhaarIdentity,
} from "../apisetu-crypto";

// Employee DigiLocker integration facade backed by the shared API Setu AuthPartner OAuth 2.0 + PKCE service.
// Keeps full backward-compatibility for HRMS routes and tests while enforcing scopes, issuer/signature checks,
// optional PAN policy, current-address comparison, and immediate token revocation.

export { isoDob, namesMatch, digilockerReadiness };
export type EAadhaar = Pick<EAadhaarIdentity, "last4" | "name" | "dob">;

export function parseEAadhaar(xml: string): EAadhaar | null {
  const parsed = parseFullEAadhaar(xml);
  return parsed ? { last4: parsed.last4, name: parsed.name, dob: parsed.dob } : null;
}

export function digilockerConfig(env: Record<string, string | undefined> = process.env) {
  return digilockerAuthConfig(env);
}

export const digilockerConfigured = () => !!digilockerConfig();

export function matchAadhaar(
  e: Pick<EAadhaarIdentity, "last4" | "name" | "dob"> & { gender?: string },
  mine: { last4: string; name: string; dob: string | null; gender?: string | null },
) {
  return matchAadhaarIdentity({ ...e, gender: e.gender ?? "" }, mine);
}

/** Starts API Setu / DigiLocker verification for an employee (team member). */
export async function beginVerify(me: Me, opts?: { declaredAddress?: string; consentGiven?: boolean }) {
  return beginConsentFlow(me.id, opts);
}

export type VerifyResult = { staffId: string; result: "verified" | "review"; why: string[] };

/**
 * Handles the API Setu / DigiLocker redirect callback for HRMS employees.
 * Preserves VerifyResult shape for HRMS callers while enforcing full signature, address, optional-PAN, and revoke checks.
 */
export async function finishVerify(code: string, state: string, error?: string, errorDescription?: string): Promise<VerifyResult> {
  const res = await finishConsentFlow({ code, state, error, errorDescription });
  const staff = { id: res.staffId, name: "Employee" };

  if (res.result === "review") {
    await audit(staff, "Aadhaar DigiLocker check did not match", res.why.length === 1 ? res.why[0] : `${res.why.length} differences`);
    return { staffId: res.staffId, result: "review", why: res.why };
  }

  await audit(
    staff,
    "Aadhaar verified with DigiLocker",
    `address=${res.addressStatus}; pan=${res.panStatus}; revoked=${res.tokenRevoked}`,
  );
  if (res.actorKind === "team") {
    await refreshKyc(res.staffId);
  }

  if (res.result === "needs_address_proof") {
    return { staffId: res.staffId, result: "review", why: res.why };
  }
  return { staffId: res.staffId, result: "verified", why: [] };
}
