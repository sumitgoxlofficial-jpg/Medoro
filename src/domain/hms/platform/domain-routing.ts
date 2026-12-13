/**
 * Hospital-owned domain routing for Medoro HMIS.
 *
 * A hospital keeps its existing public website (www.examplehospital.in) and points
 * sub-domains (hmis., patient., staff., appointments.) or a path (/hmis) at its Medoro
 * deployment. This module is pure: it parses the configured mapping, validates hostnames,
 * resolves which hospital + portal a request belongs to, and produces / checks the DNS TXT
 * token used to prove a hospital controls a domain before it is activated.
 *
 * The hospital identity resolved here is a *routing hint only*. Data access is always
 * authorised server-side against the signed-in user's own tenant (see tenant-guard.ts);
 * a hostname can never widen what a session may read.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

export const PORTALS = ["hmis", "patient", "staff", "appointments"] as const;
export type Portal = (typeof PORTALS)[number];

export type HospitalDomainEntry = {
  /** Hospital code (Hospital.code / HospitalOrganization.code). */
  hospital: string;
  /** Exact hostname, lower-case, no port. */
  host: string;
  portal: Portal;
  /** Optional path prefix for path-based deployment, e.g. "/hmis". */
  basePath?: string;
};

export type ResolvedRoute = {
  hospital: string;
  portal: Portal;
  basePath: string;
  host: string;
};

const LABEL = /^(?!-)[a-z0-9-]{1,63}(?<!-)$/;

/** RFC 1123 hostname check; rejects IPs, wildcards, ports, schemes and single-label names. */
export function isValidHostname(host: string): boolean {
  if (typeof host !== "string") return false;
  const h = host.trim().toLowerCase().replace(/\.$/, "");
  if (h.length < 4 || h.length > 253) return false;
  if (/^[\d.]+$/.test(h) || h.includes(":") || h.includes("*") || h.includes("/")) return false;
  const labels = h.split(".");
  if (labels.length < 2) return false;
  if (!/^[a-z]{2,63}$/.test(labels[labels.length - 1])) return false;
  return labels.every((l) => LABEL.test(l));
}

/** Normalises a Host header value: lower-case, strips port and trailing dot. Returns null if invalid. */
export function normaliseHost(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let h = raw.trim().toLowerCase();
  if (h.startsWith("[")) return null; // IPv6 literal — never a hospital domain
  h = h.replace(/:\d+$/, "").replace(/\.$/, "");
  return isValidHostname(h) ? h : null;
}

function normaliseBasePath(p: string | undefined): string {
  if (!p || p === "/") return "";
  const s = "/" + p.trim().replace(/^\/+|\/+$/g, "");
  if (!/^(\/[a-z0-9][a-z0-9-]{0,62})+$/.test(s)) throw new Error(`Invalid base path "${p}"`);
  return s;
}

/**
 * Parses `HMIS_DOMAINS`, a comma/newline separated list of
 *   `<hospitalCode>=<host>[/basePath][#portal]`
 * e.g. `BGH=hmis.examplehospital.in, BGH=patient.examplehospital.in#patient, BGH=www.examplehospital.in/hmis`.
 * The portal defaults to the first host label when it is a known portal name, else "hmis".
 * Throws on malformed entries or on one host+path mapped to two hospitals.
 */
export function parseDomainConfig(raw: string | undefined): HospitalDomainEntry[] {
  if (!raw || !raw.trim()) return [];
  const out: HospitalDomainEntry[] = [];
  const seen = new Map<string, string>();
  for (const part of raw.split(/[,\n]/).map((s) => s.trim()).filter(Boolean)) {
    const m = /^([A-Za-z0-9_-]{2,32})=([^#\s]+)(?:#([a-z]+))?$/.exec(part);
    if (!m) throw new Error(`Invalid HMIS_DOMAINS entry "${part}"`);
    const [, hospital, target, portalRaw] = m;
    const slash = target.indexOf("/");
    const host = (slash === -1 ? target : target.slice(0, slash)).toLowerCase();
    if (!isValidHostname(host)) throw new Error(`Invalid hostname "${host}" in HMIS_DOMAINS`);
    const basePath = normaliseBasePath(slash === -1 ? undefined : target.slice(slash));
    const first = host.split(".")[0] as Portal;
    const portal = (portalRaw ?? (PORTALS.includes(first) ? first : "hmis")) as Portal;
    if (!PORTALS.includes(portal)) throw new Error(`Unknown portal "${portalRaw}" in HMIS_DOMAINS`);
    const key = host + basePath;
    const prev = seen.get(key);
    if (prev && prev !== hospital.toUpperCase()) throw new Error(`${key} is mapped to two hospitals (${prev}, ${hospital})`);
    seen.set(key, hospital.toUpperCase());
    out.push({ hospital: hospital.toUpperCase(), host, portal, basePath: basePath || undefined });
  }
  return out;
}

/**
 * Resolves the hospital/portal for a request. Path-based entries on the same host win over the
 * bare host when the path matches, longest prefix first. Returns null for unknown hosts (the
 * Medoro default site handles those).
 */
export function resolveRoute(entries: HospitalDomainEntry[], hostHeader: string | null | undefined, pathname: string): ResolvedRoute | null {
  const host = normaliseHost(hostHeader);
  if (!host) return null;
  const candidates = entries
    .filter((e) => e.host === host)
    .filter((e) => !e.basePath || pathname === e.basePath || pathname.startsWith(e.basePath + "/"))
    .sort((a, b) => (b.basePath?.length ?? 0) - (a.basePath?.length ?? 0));
  const e = candidates[0];
  return e ? { hospital: e.hospital, portal: e.portal, basePath: e.basePath ?? "", host } : null;
}

/** Which app routes each portal may serve. Staff/admin routes are never reachable from the patient portal. */
export function portalAllowsPath(portal: Portal, pathWithinApp: string): boolean {
  const p = pathWithinApp || "/";
  const common = p.startsWith("/_next") || p.startsWith("/api/health") || p === "/favicon.ico" || p === "/robots.txt";
  if (common) return true;
  switch (portal) {
    case "patient":
      return p === "/" || p.startsWith("/hospital") || p.startsWith("/api/public/hospital") || p.startsWith("/pharmacy/track") || p.startsWith("/pharmacy/book") || p.startsWith("/api/v1/pharmacy/tracking");
    case "appointments":
      return p === "/" || p.startsWith("/hospital/preregistration") || p.startsWith("/api/public/hospital/preregistration");
    case "staff":
    case "hmis":
      return true;
  }
}

/** Origins allowed for CORS / CSRF origin checks: exactly the configured hosts over HTTPS. */
export function allowedOrigins(entries: HospitalDomainEntry[]): string[] {
  return [...new Set(entries.map((e) => `https://${e.host}`))];
}

// ── Domain ownership verification (DNS TXT) ──────────────────────────────────────────

export const VERIFY_LABEL = "_medoro-verify";

/** Deterministic TXT value: HMAC(secret, hospital|host). The hospital publishes it at `_medoro-verify.<host>`. */
export function domainVerificationToken(secret: string, hospital: string, host: string): string {
  if (!secret || secret.length < 16) throw new Error("Verification secret must be at least 16 characters");
  const h = normaliseHost(host);
  if (!h) throw new Error(`Invalid hostname "${host}"`);
  return "medoro-site-verification=" + createHmac("sha256", secret).update(`${hospital.toUpperCase()}|${h}`).digest("base64url");
}

/** True when any of the TXT records found for `_medoro-verify.<host>` equals the expected token. */
export function verifyDomainTxt(secret: string, hospital: string, host: string, txtRecords: string[][]): boolean {
  const expected = Buffer.from(domainVerificationToken(secret, hospital, host));
  return txtRecords.some((chunks) => {
    const got = Buffer.from(chunks.join(""));
    return got.length === expected.length && timingSafeEqual(got, expected);
  });
}
