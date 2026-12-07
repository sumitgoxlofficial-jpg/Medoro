import { createHash, createVerify, X509Certificate } from "node:crypto";

// Pure API Setu / DigiLocker XML, OIDC, scope, identity, PAN, and address verification utilities.
// Contains zero database or Next.js runtime dependencies so it is deterministically testable without network or DB.

export const ALLOWED_DIGILOCKER_SCOPES = [
  "openid",
  "profile",
  "address",
  "files.issueddocs",
  "issued_docs",
  "eaadhaar",
  "partners.PANCR",
  "partners.ADHAR",
] as const;

export const DEFAULT_DIGILOCKER_SCOPES = ["openid", "profile", "address", "files.issueddocs"] as const;

const ALLOWED_SCOPE_SET = new Set<string>(ALLOWED_DIGILOCKER_SCOPES);

/** Resolves and strictly filters requested DigiLocker OAuth scopes to approved minimal scopes only. */
export function resolveApprovedScopes(raw?: string): string[] {
  const input = (raw ?? "").trim();
  if (!input) return [...DEFAULT_DIGILOCKER_SCOPES];
  const requested = input.split(/[\s,]+/).map((s) => s.trim()).filter(Boolean);
  const filtered = [...new Set(requested.filter((s) => ALLOWED_SCOPE_SET.has(s)))];
  return filtered.length ? filtered : [...DEFAULT_DIGILOCKER_SCOPES];
}

export function normalizeGrantedScopes(grantedRaw: string | undefined, requested: string[]): Set<string> {
  if (!grantedRaw || !grantedRaw.trim()) return new Set(requested);
  const granted = grantedRaw.split(/[\s,]+/).map((s) => s.trim()).filter(Boolean);
  const reqSet = new Set(requested);
  return new Set(granted.filter((s) => reqSet.has(s) && ALLOWED_SCOPE_SET.has(s)));
}

export type ParsedAddress = {
  house?: string;
  street?: string;
  loc?: string;
  vtc?: string;
  dist?: string;
  state?: string;
  pc?: string;
  formatted: string;
};

export type EAadhaarIdentity = {
  last4: string;
  name: string;
  dob: string;
  gender: string;
  address: ParsedAddress | null;
};

export type IssuedPanIdentity = {
  panMasked: string;
  panHash: string;
  name: string;
  dob: string;
};

export type XmlVerificationReport = {
  signaturePresent: boolean;
  digestValid: boolean | null;
  signatureValid: boolean;
  issuerId: string;
  issuerTrusted: boolean;
  reason?: string;
};

const TRUSTED_ISSUER_PREFIXES = [
  "in.gov.uidai",
  "uidai",
  "in.gov.incometax",
  "incometax",
  "nsdl",
  "utiitsl",
  "in.gov.cbdt",
];

export function isTrustedIssuer(issuerId: string): boolean {
  const norm = issuerId.trim().toLowerCase();
  if (!norm) return false;
  return TRUSTED_ISSUER_PREFIXES.some((p) => norm === p || norm.startsWith(p + ".") || norm.includes(p));
}

function xmlAttr(xml: string, tag: string, attr: string): string {
  return new RegExp(`<${tag}\\b[^>]*?\\b${attr}="([^"]*)"`, "i").exec(xml)?.[1]?.trim() ?? "";
}

function xmlTagText(xml: string, tag: string): string {
  const m = new RegExp(`<(?:[\\w-]+:)?${tag}\\b[^>]*>([\\s\\S]*?)</(?:[\\w-]+:)?${tag}>`, "i").exec(xml);
  return m ? m[1].trim() : "";
}

/** Converts dd-mm-yyyy, dd/mm/yyyy, ddmmyyyy or yyyy-mm-dd -> yyyy-mm-dd ("" when invalid). */
export function isoDob(raw: string): string {
  const s = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = /^(\d{2})[-/]?(\d{2})[-/]?(\d{4})$/.exec(s);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : "";
}

export function normalizeGender(raw: string): "M" | "F" | "O" | "" {
  const g = raw.trim().toUpperCase();
  if (!g) return "";
  if (g === "M" || g === "MALE") return "M";
  if (g === "F" || g === "FEMALE") return "F";
  if (g === "T" || g === "TRANSGENDER" || g === "O" || g === "OTHER") return "O";
  return "";
}

export function gendersMatch(a: string, b: string): boolean {
  const na = normalizeGender(a);
  const nb = normalizeGender(b);
  if (!na || !nb) return true; // only fail when both sides supply a gender that differs
  return na === nb;
}

const nameTokens = (n: string) =>
  n
    .toLowerCase()
    .replace(/[^a-z\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t && !["mr", "mrs", "ms", "shri", "smt", "dr", "late"].includes(t));

/** Deterministic person name check allowing word subsets & single-letter initials. */
export function namesMatch(a: string, b: string): boolean {
  const [short, long] = [nameTokens(a), nameTokens(b)].sort((p, q) => p.length - q.length);
  const same = (t: string, u: string) =>
    u === t || (t.length === 1 && u.startsWith(t)) || (u.length === 1 && t.startsWith(u));
  return short.length > 0 && short.every((t) => long.some((u) => same(t, u)));
}

export function maskPan(pan: string): string {
  const clean = pan.trim().toUpperCase();
  return clean.length === 10 ? `${clean.slice(0, 2)}•••••${clean.slice(-3)}` : "";
}

export function hashIdentifier(raw: string): string {
  return createHash("sha256").update("medoro-id:" + raw.trim().toUpperCase()).digest("hex");
}

/** Parses consented e-Aadhaar XML (UidData / Poi / Poa). Never returns the full 12-digit UID. */
export function parseEAadhaar(xml: string): EAadhaarIdentity | null {
  const uid = xmlAttr(xml, "UidData", "uid").replace(/[^\dxX]/g, "");
  const uidDigits = uid.replace(/\D/g, "");
  const name = xmlAttr(xml, "Poi", "name");
  if (uidDigits.length < 4 || !name) return null;
  const dob = isoDob(xmlAttr(xml, "Poi", "dob"));
  const gender = xmlAttr(xml, "Poi", "gender");

  const house = xmlAttr(xml, "Poa", "house");
  const street = xmlAttr(xml, "Poa", "street");
  const loc = xmlAttr(xml, "Poa", "loc");
  const vtc = xmlAttr(xml, "Poa", "vtc");
  const dist = xmlAttr(xml, "Poa", "dist");
  const state = xmlAttr(xml, "Poa", "state");
  const pc = xmlAttr(xml, "Poa", "pc");
  const lm = xmlAttr(xml, "Poa", "lm");
  const parts = [house, street, lm, loc, vtc, dist, state, pc].filter(Boolean);
  const address: ParsedAddress | null = parts.length
    ? { house, street, loc, vtc, dist, state, pc, formatted: parts.join(", ") }
    : null;

  return { last4: uidDigits.slice(-4), name, dob, gender, address };
}

/** Parses OIDC / DigiLocker User Details JSON payload (/public/oauth2/1/user or ID token claims). */
export function parseUserDetails(payload: Record<string, unknown>): {
  digilockerIdHash: string;
  name: string;
  dob: string;
  gender: string;
  address: ParsedAddress | null;
} {
  const sub = String(payload.digilockerid ?? payload.sub ?? "").trim();
  const name = String(payload.name ?? payload.given_name ?? "").trim();
  const dob = isoDob(String(payload.dob ?? payload.birthdate ?? ""));
  const gender = String(payload.gender ?? "").trim();

  let address: ParsedAddress | null = null;
  const rawAddr = payload.address;
  if (typeof rawAddr === "string" && rawAddr.trim()) {
    const pc = /\b([1-9]\d{5})\b/.exec(rawAddr)?.[1] ?? "";
    address = { formatted: rawAddr.trim(), pc };
  } else if (rawAddr && typeof rawAddr === "object") {
    const a = rawAddr as Record<string, unknown>;
    const formatted = String(a.formatted ?? [a.street_address, a.locality, a.region, a.postal_code].filter(Boolean).join(", ")).trim();
    const pc = String(a.postal_code ?? a.pc ?? /\b([1-9]\d{5})\b/.exec(formatted)?.[1] ?? "").trim();
    if (formatted) {
      address = {
        formatted,
        loc: String(a.locality ?? ""),
        state: String(a.region ?? ""),
        pc,
      };
    }
  }
  return { digilockerIdHash: sub ? hashIdentifier(sub) : "", name, dob, gender, address };
}

/** Parses PAN XML returned via DigiLocker Issued Documents (without storing full PAN unmasked). */
export function parseIssuedPanXml(xml: string): IssuedPanIdentity | null {
  const panNum = (xmlAttr(xml, "PAN", "num") || xmlAttr(xml, "Certificate", "number") || xmlTagText(xml, "pan") || xmlTagText(xml, "PAN"))
    .trim()
    .toUpperCase();
  if (!/^[A-Z]{5}\d{4}[A-Z]$/.test(panNum)) return null;
  const name = (xmlAttr(xml, "Person", "name") || xmlAttr(xml, "Holder", "name") || xmlTagText(xml, "Name") || xmlAttr(xml, "Poi", "name")).trim();
  const dob = isoDob(xmlAttr(xml, "Person", "dob") || xmlAttr(xml, "Holder", "dob") || xmlTagText(xml, "DOB") || xmlAttr(xml, "Poi", "dob"));
  if (!name) return null;
  return {
    panMasked: maskPan(panNum),
    panHash: hashIdentifier(panNum),
    name,
    dob,
  };
}

/**
 * Verifies document issuer trust metadata and embedded XMLDSig digital signature (<Signature>) using Node crypto.
 * Fails closed: never marks a signature valid if <Signature> is missing, the digest mismatches, or RSA verification fails.
 */
export function verifyXmlDocument(xml: string, expectedIssuerId = ""): XmlVerificationReport {
  const issuerAttr = xmlAttr(xml, "Certificate", "issuer") || xmlAttr(xml, "IssuedTo", "issuer") || expectedIssuerId;
  const sigMatch = /<(?:[\w-]+:)?Signature\b[^>]*>([\s\S]*?)<\/(?:[\w-]+:)?Signature>/i.exec(xml);
  const issuerTrusted = issuerAttr ? isTrustedIssuer(issuerAttr) : false;

  if (!sigMatch) {
    return {
      signaturePresent: false,
      digestValid: null,
      signatureValid: false,
      issuerId: issuerAttr,
      issuerTrusted,
      reason: "XML digital signature element is absent.",
    };
  }

  const sigBlock = sigMatch[0];
  const signedInfoMatch = /<([\w-]+:)?SignedInfo\b[^>]*>([\s\S]*?)<\/\1SignedInfo>/i.exec(sigBlock);
  const sigValB64 = xmlTagText(sigBlock, "SignatureValue").replace(/\s+/g, "");
  const certB64 = xmlTagText(sigBlock, "X509Certificate").replace(/\s+/g, "");
  const digestValB64 = xmlTagText(sigBlock, "DigestValue").replace(/\s+/g, "");
  const sigAlg = xmlAttr(sigBlock, "SignatureMethod", "Algorithm").toLowerCase();
  const digAlg = xmlAttr(sigBlock, "DigestMethod", "Algorithm").toLowerCase();

  if (!signedInfoMatch || !sigValB64 || !certB64) {
    return {
      signaturePresent: true,
      digestValid: null,
      signatureValid: false,
      issuerId: issuerAttr,
      issuerTrusted,
      reason: "Incomplete XMLDSig elements (SignedInfo/SignatureValue/X509Certificate missing).",
    };
  }

  let digestValid: boolean | null = null;
  if (digestValB64) {
    const hashAlg = digAlg.includes("sha1") ? "sha1" : "sha256";
    // Strip the enveloped <Signature> block to hash the signed document payload deterministically.
    const docWithoutSig = xml.replace(sigBlock, "");
    const computedB64 = createHash(hashAlg).update(docWithoutSig, "utf8").digest("base64");
    const computedNormalizedB64 = createHash(hashAlg).update(docWithoutSig.trim(), "utf8").digest("base64");
    digestValid = computedB64 === digestValB64 || computedNormalizedB64 === digestValB64;
  }

  try {
    const pem = `-----BEGIN CERTIFICATE-----\n${certB64.match(/.{1,64}/g)?.join("\n") ?? certB64}\n-----END CERTIFICATE-----`;
    const cert = new X509Certificate(pem);
    const now = Date.now();
    const from = Date.parse(cert.validFrom);
    const to = Date.parse(cert.validTo);
    if (Number.isFinite(from) && Number.isFinite(to) && (now < from || now > to)) {
      return {
        signaturePresent: true,
        digestValid,
        signatureValid: false,
        issuerId: issuerAttr,
        issuerTrusted,
        reason: "Signing X509 certificate is expired or not yet valid.",
      };
    }

    const verifyAlg = sigAlg.includes("sha1") ? "RSA-SHA1" : "RSA-SHA256";
    const verifier = createVerify(verifyAlg);
    verifier.update(signedInfoMatch[0], "utf8");
    const sigOk = verifier.verify(cert.publicKey, Buffer.from(sigValB64, "base64"));

    const valid = sigOk && (digestValid === null || digestValid === true);
    return {
      signaturePresent: true,
      digestValid,
      signatureValid: valid,
      issuerId: issuerAttr,
      issuerTrusted,
      reason: valid ? undefined : digestValid === false ? "XML document digest mismatch." : "RSA signature verification failed.",
    };
  } catch {
    return {
      signaturePresent: true,
      digestValid,
      signatureValid: false,
      issuerId: issuerAttr,
      issuerTrusted,
      reason: "Invalid signing X509 certificate or signature format.",
    };
  }
}

export function matchAadhaarIdentity(
  e: Pick<EAadhaarIdentity, "last4" | "name" | "dob" | "gender">,
  mine: { last4?: string | null; name: string; dob?: string | null; gender?: string | null },
): string[] {
  const why: string[] = [];
  if (mine.last4 && e.last4 !== mine.last4) {
    why.push("The last four digits of the Aadhaar number you entered do not match your DigiLocker Aadhaar.");
  }
  if (!namesMatch(e.name, mine.name)) {
    why.push("The name on your DigiLocker Aadhaar does not match your name in Medoro.");
  }
  if (mine.dob && e.dob && e.dob !== mine.dob) {
    why.push("The date of birth on your DigiLocker Aadhaar does not match the one in your profile.");
  }
  if (mine.gender && e.gender && !gendersMatch(e.gender, mine.gender)) {
    why.push("The gender on your DigiLocker Aadhaar does not match your profile.");
  }
  return why;
}

const ADDR_STOPWORDS = new Set([
  "india", "pin", "pincode", "zip", "po", "ps", "dist", "district", "state", "road", "rd",
  "street", "st", "lane", "near", "opp", "opposite", "behind", "house", "flat", "floor",
  "no", "number", "s", "o", "d", "w", "c", "sector", "block", "phase",
]);

function addressTokens(raw: string): string[] {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !ADDR_STOPWORDS.has(t));
}

function extractPin(raw: string): string {
  return /\b([1-9]\d{5})\b/.exec(raw)?.[1] ?? "";
}

export type AddressComparisonStatus = "matched" | "mismatch" | "missing_declared" | "missing_document";

/**
 * Deterministically compares the consented DigiLocker address with the applicant's declared current address.
 * Never treats an older Aadhaar address as current residence if declared current address is missing or differs.
 */
export function compareDeclaredAddress(
  digiAddress: ParsedAddress | null,
  declaredCurrentAddress: string,
): { status: AddressComparisonStatus; reason: string } {
  const declared = declaredCurrentAddress.trim();
  if (!declared || addressTokens(declared).length < 2) {
    return {
      status: "missing_declared",
      reason: "Current residential address was not declared. Provide current address or alternative current-address proof.",
    };
  }
  if (!digiAddress || !digiAddress.formatted.trim()) {
    return {
      status: "missing_document",
      reason: "DigiLocker did not provide an address. Upload alternative current-address proof.",
    };
  }

  const digiPin = digiAddress.pc?.trim() || extractPin(digiAddress.formatted);
  const decPin = extractPin(declared);
  if (digiPin && decPin && digiPin !== decPin) {
    return {
      status: "mismatch",
      reason: "PIN code of your declared current address differs from your DigiLocker Aadhaar address. Alternative current-address proof is required.",
    };
  }

  const a = addressTokens(digiAddress.formatted);
  const b = addressTokens(declared);
  const setA = new Set(a);
  const setB = new Set(b);
  const shorter = a.length <= b.length ? a : b;
  const targetSet = a.length <= b.length ? setB : setA;
  const overlap = shorter.filter((t) => targetSet.has(t)).length;
  const ratio = shorter.length ? overlap / shorter.length : 0;

  if (overlap >= 2 && ratio >= 0.5) {
    return { status: "matched", reason: "Declared current address matches consented DigiLocker address." };
  }
  return {
    status: "mismatch",
    reason: "Declared current address differs from your DigiLocker Aadhaar address. Upload alternative current-address proof.",
  };
}
