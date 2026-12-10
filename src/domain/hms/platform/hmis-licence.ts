/**
 * Offline-verifiable HMIS licence.
 *
 * A hospital-owned deployment receives a licence file signed with Medoro's Ed25519 key. The
 * server verifies it locally with the public key; it never has to reach Medoro to let a doctor
 * sign in or save a record.
 *
 * Safety rules encoded here (MEDORO_OFFLINE_OPERATION.md §Licensing):
 *  - There are no feature tiers: every licence grants the complete HMIS.
 *  - Clinical access (reading records, emergency workflows, documentation, orders, results,
 *    dispensing, billing of care given) is NEVER blocked by licence state — not by expiry, not by
 *    a missing or tampered file. Licence state only drives notices and the update channel.
 *  - Suspension/termination is a contractual process, not a remote kill switch; the furthest an
 *    expired licence goes is withholding *new software updates* and showing a banner to admins.
 */
import { sign, verify, createPrivateKey, createPublicKey, type KeyObject } from "node:crypto";

export type HmisLicence = {
  v: 1;
  product: "medoro-hmis";
  licenceId: string;
  hospitalCode: string;
  hospitalName: string;
  deployment: "cloud" | "onprem" | "private-cloud" | "hybrid";
  issuedAt: string; // ISO
  validUntil: string; // YYYY-MM-DD, inclusive
  /** Days after validUntil in which updates are still offered and only a reminder is shown. */
  graceDays: number;
  /** Optional hostnames this licence is issued for (informational; mismatch is a warning, not a block). */
  hosts?: string[];
};

export type SignedLicence = { licence: string; sig: string };

export type LicenceState =
  | { status: "valid"; licence: HmisLicence; daysLeft: number; notice: null | string }
  | { status: "grace"; licence: HmisLicence; daysLeft: number; notice: string }
  | { status: "expired"; licence: HmisLicence; daysLeft: number; notice: string }
  | { status: "missing" | "invalid"; licence: null; daysLeft: null; notice: string };

export type LicenceCapabilities = {
  /** Always true. Patient care must not depend on a licence check. */
  clinicalOperations: true;
  staffLogin: true;
  dataExport: true;
  /** Whether the update channel offers new releases. */
  softwareUpdates: boolean;
  /** Whether hospital administrators should see a renewal banner. */
  adminBanner: boolean;
};

function keyOf(raw: string, kind: "private" | "public"): KeyObject {
  const s = raw.trim();
  if (s.includes("-----BEGIN")) return kind === "private" ? createPrivateKey(s) : createPublicKey(s);
  const der = Buffer.from(s, "base64");
  return kind === "private" ? createPrivateKey({ key: der, format: "der", type: "pkcs8" }) : createPublicKey({ key: der, format: "der", type: "spki" });
}

export function signLicence(l: HmisLicence, privateKey: string): SignedLicence {
  const body = Buffer.from(JSON.stringify(l));
  return { licence: body.toString("base64url"), sig: sign(null, body, keyOf(privateKey, "private")).toString("base64url") };
}

/** Returns the licence only if the signature verifies and the document is well-formed. */
export function verifyLicence(s: unknown, publicKey: string): HmisLicence | null {
  if (!s || typeof s !== "object") return null;
  const { licence, sig } = s as Partial<SignedLicence>;
  if (typeof licence !== "string" || typeof sig !== "string") return null;
  const body = Buffer.from(licence, "base64url");
  try {
    if (!verify(null, body, keyOf(publicKey, "public"), Buffer.from(sig, "base64url"))) return null;
    const l = JSON.parse(body.toString("utf8")) as HmisLicence;
    if (l?.v !== 1 || l.product !== "medoro-hmis" || typeof l.hospitalCode !== "string") return null;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(l.validUntil) || !Number.isInteger(l.graceDays) || l.graceDays < 0) return null;
    return l;
  } catch {
    return null;
  }
}

const DAY = 86_400_000;

/** Evaluates a (possibly absent) signed licence at `now`. Never throws. */
export function licenceState(signed: unknown, publicKey: string | undefined, now: Date): LicenceState {
  if (!signed) return { status: "missing", licence: null, daysLeft: null, notice: "No HMIS licence file is installed. Clinical operations continue; ask Medoro support for your licence file." };
  const l = publicKey ? verifyLicence(signed, publicKey) : null;
  if (!l) return { status: "invalid", licence: null, daysLeft: null, notice: "The installed HMIS licence file could not be verified. Clinical operations continue; contact Medoro support." };
  const end = Date.parse(l.validUntil + "T23:59:59.999+05:30");
  const daysLeft = Math.floor((end - now.getTime()) / DAY);
  if (daysLeft >= 0) {
    return { status: "valid", licence: l, daysLeft, notice: daysLeft <= 30 ? `HMIS licence renews in ${daysLeft} day(s) (valid until ${l.validUntil}).` : null };
  }
  if (-daysLeft <= l.graceDays) {
    return { status: "grace", licence: l, daysLeft, notice: `HMIS licence ended on ${l.validUntil}; ${l.graceDays + daysLeft} grace day(s) left for renewal. Clinical operations are unaffected.` };
  }
  return { status: "expired", licence: l, daysLeft, notice: `HMIS licence ended on ${l.validUntil}. New software updates are paused until renewal. Clinical operations and data access are unaffected.` };
}

export function capabilitiesFor(state: LicenceState): LicenceCapabilities {
  return {
    clinicalOperations: true,
    staffLogin: true,
    dataExport: true,
    softwareUpdates: state.status === "valid" || state.status === "grace",
    adminBanner: state.notice !== null,
  };
}
