import "server-only";
import { z } from "zod";
import { db } from "@/server/db";
import { UserError } from "@/server/action";
import { seal, unseal } from "@/server/vault";
import { maskAadhaar, onlyDigits, spacedAadhaar, validAadhaar } from "@/lib/aadhaar";
import { rateLimit } from "@/server/rate-limit";
import { audit, need, notify, type Me } from "./auth";
import { saveDeclaredCurrentAddress } from "../apisetu-digilocker";

// Identity verification for MEDORO employees and reference partners:
// - Aadhaar: verified through consent-based API Setu / DigiLocker AuthPartner flow, or checked by HR against an uploaded card.
// - Address: declared current address compared deterministically with DigiLocker address; mismatches require alternative address proof.
// - PAN: OPTIONAL. If supplied, verified via DigiLocker issued docs / external PAN service / HR card check; if absent, KYC continues without PAN.

export const AADHAAR_DOC = "Aadhaar card";
export const PAN_DOC = "PAN card";
export const ADDRESS_DOC = "Address proof";

/**
 * Recomputes HRMS KYC state for an employee:
 * - Aadhaar proof required (DigiLocker verified or Aadhaar card uploaded/checked)
 * - PAN is OPTIONAL: only requires proof/check when the employee entered a PAN number or uploaded a PAN card
 * - Address: if DigiLocker address differed from declared current address, requires alternative "Address proof" document
 */
export async function refreshKyc(staffId: string) {
  const [p, docs, iv] = await Promise.all([
    db.hrProfile.findUnique({
      where: { staffId },
      select: { aadhaarLast4: true, panMasked: true, aadhaarVerifiedAt: true, kycSubmittedAt: true, kycVerifiedAt: true },
    }),
    db.hrDocument.findMany({
      where: { staffId, kind: { in: [AADHAAR_DOC, PAN_DOC, ADDRESS_DOC] } },
      orderBy: { createdAt: "desc" },
      select: { kind: true, verifiedAt: true },
    }),
    db.staffIdentityVerification.findUnique({
      where: { staffId },
      select: { panStatus: true, panOptionalProvided: true, addressStatus: true },
    }),
  ]);
  if (!p) return null;

  const aDoc = docs.find((d) => d.kind === AADHAAR_DOC);
  const pDoc = docs.find((d) => d.kind === PAN_DOC);
  const addrDoc = docs.find((d) => d.kind === ADDRESS_DOC);

  const aadhaarProof = !!p.aadhaarVerifiedAt || !!aDoc;
  const aadhaarChecked = !!p.aadhaarVerifiedAt || !!aDoc?.verifiedAt;

  // PAN is optional: when omitted everywhere, employee is not blocked.
  const panSupplied = !!p.panMasked || !!pDoc || !!iv?.panOptionalProvided;
  const panViaApiSetu = iv?.panStatus === "matched" || iv?.panStatus === "active_verified";
  const panSubmitted = !panSupplied || !!pDoc || panViaApiSetu;
  const panVerified = !panSupplied || !!pDoc?.verifiedAt || panViaApiSetu;

  // Address policy: if DigiLocker detected mismatch with declared current address, alternative proof is mandatory.
  const addrMismatch = iv?.addressStatus === "mismatch" || iv?.addressStatus === "alt_proof_submitted";
  const addrSubmitted = !addrMismatch || !!addrDoc;
  const addrChecked = !addrMismatch || iv?.addressStatus === "alt_proof_verified" || !!addrDoc?.verifiedAt;

  const submitted = !!p.aadhaarLast4 && aadhaarProof && panSubmitted && addrSubmitted;
  const verified = submitted && aadhaarChecked && panVerified && addrChecked;

  const now = new Date();
  const data = {
    kycSubmittedAt: submitted ? p.kycSubmittedAt ?? now : null,
    kycVerifiedAt: verified ? p.kycVerifiedAt ?? now : null,
  };
  if ((data.kycSubmittedAt === null) !== (p.kycSubmittedAt === null) || (data.kycVerifiedAt === null) !== (p.kycVerifiedAt === null)) {
    await db.hrProfile.update({ where: { staffId }, data });
  }
  return { submitted, verified, justVerified: verified && !p.kycVerifiedAt };
}

const numbers = z.object({
  aadhaar: z.string().transform(onlyDigits).refine((d) => !d || validAadhaar(d), "That Aadhaar number isn’t valid. Check all 12 digits.").default(""),
  pan: z.string().trim().toUpperCase().regex(/^$|^[A-Z]{5}\d{4}[A-Z]$/, "PAN looks wrong (e.g. ABCDE1234F).").default(""),
  declaredAddress: z.string().trim().max(500).optional(),
  consent: z.boolean().default(false),
});

/** Saves Aadhaar, optional PAN, and optional declared current address with explicit consent. */
export async function saveKycNumbers(me: Me, raw: z.input<typeof numbers>) {
  const i = numbers.parse(raw);
  if (!i.aadhaar && !i.pan && !i.declaredAddress) throw new UserError("Enter your Aadhaar number, optional PAN, or current address.");
  if (!i.consent) throw new UserError("Tick the box to allow Medoro to verify your identity with consent.");

  const h = await db.hrProfile.findUniqueOrThrow({ where: { staffId: me.id }, select: { aadhaarLast4: true } });
  const data: Record<string, unknown> = {};
  if (i.aadhaar) {
    data.aadhaarSealed = new Uint8Array(seal(i.aadhaar));
    data.aadhaarLast4 = i.aadhaar.slice(-4);
    if (i.aadhaar.slice(-4) !== h.aadhaarLast4) {
      data.aadhaarVerifiedAt = null;
      data.aadhaarVerifiedBy = "";
    }
  }
  data.kycNote = "";
  if (i.pan) {
    data.panSealed = new Uint8Array(seal(i.pan));
    data.panMasked = i.pan.slice(0, 2) + "•••••" + i.pan.slice(-3);
  }
  await db.hrProfile.update({ where: { staffId: me.id }, data });

  if (i.declaredAddress && i.declaredAddress.trim().length >= 10) {
    await saveDeclaredCurrentAddress(me.id, "team", i.declaredAddress);
  }

  await audit(
    me,
    "KYC numbers saved",
    `${i.aadhaar ? "Aadhaar" : ""}${i.aadhaar && i.pan ? " and " : ""}${i.pan ? "PAN" : ""} · consent given`,
  );
  return refreshKyc(me.id);
}

export async function skipKyc(me: Me) {
  await db.hrProfile.update({ where: { staffId: me.id }, data: { kycSkippedAt: new Date() } });
  await audit(me, "KYC skipped", "Chose to add identity verification later");
  return { skipped: true };
}

export type KycState = Awaited<ReturnType<typeof kycState>>;

export async function kycState(staffId: string) {
  const [p, docs, iv] = await Promise.all([
    db.hrProfile.findUnique({
      where: { staffId },
      select: { aadhaarLast4: true, aadhaarVerifiedAt: true, aadhaarVerifiedBy: true, panMasked: true, address: true, kycSubmittedAt: true, kycVerifiedAt: true, kycNote: true },
    }),
    db.hrDocument.findMany({
      where: { staffId, kind: { in: [AADHAAR_DOC, PAN_DOC, ADDRESS_DOC] } },
      orderBy: { createdAt: "desc" },
      select: { kind: true, verifiedAt: true },
    }),
    db.staffIdentityVerification.findUnique({
      where: { staffId },
      select: {
        declaredCurrentAddress: true,
        addressStatus: true,
        addressSource: true,
        panStatus: true,
        panSignatureValid: true,
        aadhaarIssuerId: true,
        aadhaarSignatureValid: true,
        consentedScopes: true,
        lastTokenRevokedAt: true,
        overallStatus: true,
      },
    }),
  ]);
  const doc = (k: string) => {
    const d = docs.find((x) => x.kind === k);
    return d ? (d.verifiedAt ? ("verified" as const) : ("uploaded" as const)) : ("none" as const);
  };
  const panApiVerified = iv?.panStatus === "matched" || iv?.panStatus === "active_verified";
  return {
    aadhaar: {
      masked: maskAadhaar(p?.aadhaarLast4 ?? ""),
      entered: !!p?.aadhaarLast4,
      doc: doc(AADHAAR_DOC),
      digilocker: !!p?.aadhaarVerifiedAt && p.aadhaarVerifiedBy === "DigiLocker",
      verifiedBy: p?.aadhaarVerifiedAt ? p.aadhaarVerifiedBy : "",
      verified: !!p?.aadhaarVerifiedAt || doc(AADHAAR_DOC) === "verified",
      issuerId: iv?.aadhaarIssuerId ?? "",
      signatureValid: iv?.aadhaarSignatureValid ?? false,
    },
    pan: {
      masked: p?.panMasked ?? "",
      entered: !!p?.panMasked,
      doc: doc(PAN_DOC),
      status: iv?.panStatus ?? (p?.panMasked ? "manual_review" : "absent"),
      verified: panApiVerified || doc(PAN_DOC) === "verified",
      optional: true,
    },
    address: {
      declared: iv?.declaredCurrentAddress || p?.address || "",
      status: iv?.addressStatus ?? "pending",
      doc: doc(ADDRESS_DOC),
      needsAlternativeProof: iv?.addressStatus === "mismatch",
      verified: iv?.addressStatus === "matched" || iv?.addressStatus === "alt_proof_verified" || doc(ADDRESS_DOC) === "verified",
    },
    tokenRevoked: !!iv?.lastTokenRevokedAt,
    consentedScopes: iv?.consentedScopes ?? "",
    submitted: !!p?.kycSubmittedAt,
    verified: !!p?.kycVerifiedAt,
    note: p?.kycNote ?? "",
  };
}

export async function kycStateFor(me: Me, staffId: string) {
  need(me, "employees");
  return kycState(staffId);
}

export const kycLabel = (p: { kycSubmittedAt: Date | null; kycVerifiedAt: Date | null } | null | undefined) =>
  p?.kycVerifiedAt ? ("verified" as const) : p?.kycSubmittedAt ? ("submitted" as const) : ("missing" as const);

export async function revealKyc(me: Me, staffId: string) {
  need(me, "employees");
  if (!(await rateLimit(`kyc-reveal:${me.id}`, 30, 3600_000))) {
    await audit(me, "KYC numbers refused", `${staffId} · more than 30 openings in an hour`);
    throw new UserError("You have opened a lot of Aadhaar and PAN numbers in the last hour. Try again later.");
  }
  const p = await db.hrProfile.findUnique({
    where: { staffId },
    select: { aadhaarSealed: true, panSealed: true, staff: { select: { empNo: true } } },
  });
  if (!p) throw new UserError("Employee not found.");
  await audit(me, "KYC numbers opened", p.staff.empNo);
  return {
    aadhaar: p.aadhaarSealed ? spacedAadhaar(unseal(p.aadhaarSealed).toString()) : "",
    pan: p.panSealed ? unseal(p.panSealed).toString() : "",
  };
}

export async function notifyVerified(staffId: string) {
  await notify([staffId], "Your identity verification is complete. Thank you.", "profile");
}
