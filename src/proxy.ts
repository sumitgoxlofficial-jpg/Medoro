import { NextResponse, type NextRequest } from "next/server";
import { securityHeaders } from "@/server/security-headers";
import { parseDomainConfig, portalAllowsPath, resolveRoute, type HospitalDomainEntry } from "@/domain/hms/platform/domain-routing";

let domainCache: { raw: string | undefined; entries: HospitalDomainEntry[] } | null = null;
function hospitalDomains(): HospitalDomainEntry[] {
  const raw = process.env.HMIS_DOMAINS;
  if (!domainCache || domainCache.raw !== raw) domainCache = { raw, entries: parseDomainConfig(raw) };
  return domainCache.entries;
}

/** Per-request CSP nonce plus security headers. Authentication is enforced in pages and handlers, not here. */
export function proxy(req: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const https = req.nextUrl.protocol === "https:" || req.headers.get("x-forwarded-proto")?.split(",")[0].trim() === "https";
  const headers = securityHeaders({ nonce, https, path: req.nextUrl.pathname, dev: process.env.NODE_ENV === "development" });
  const reqHeaders = new Headers(req.headers);
  // Hospital/portal routing hints are set only here, never trusted from the client.
  reqHeaders.delete("x-medoro-hospital");
  reqHeaders.delete("x-medoro-portal");
  const route = resolveRoute(hospitalDomains(), req.headers.get("host"), req.nextUrl.pathname);
  if (route) {
    const within = route.basePath ? req.nextUrl.pathname.slice(route.basePath.length) || "/" : req.nextUrl.pathname;
    if (!portalAllowsPath(route.portal, within)) {
      const denied = new NextResponse("Not found", { status: 404 });
      for (const [k, v] of Object.entries(headers)) denied.headers.set(k, v);
      return denied;
    }
    reqHeaders.set("x-medoro-hospital", route.hospital);
    reqHeaders.set("x-medoro-portal", route.portal);
  }
  reqHeaders.set("x-nonce", nonce);
  reqHeaders.set("content-security-policy", headers["Content-Security-Policy"]);
  const res = NextResponse.next({ request: { headers: reqHeaders } });
  for (const [k, v] of Object.entries(headers)) res.headers.set(k, v);
  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
};
