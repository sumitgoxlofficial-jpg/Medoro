const ALLOWED_NEXT = ["/hms", "/dist", "/app"] as const;

/** Allows only safe internal Medoro workspace paths (/hms, /dist, /app and sub-paths). */
export function safeAuthNext(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const v = raw.trim();
  if (!v.startsWith("/") || v.startsWith("//") || v.includes("\\") || v.includes("@") || v.includes("://")) {
    return null;
  }
  const path = v.split(/[?#]/)[0];
  return ALLOWED_NEXT.some((p) => path === p || path.startsWith(`${p}/`)) ? v : null;
}

/** Default landing route after sign-in for a tenant product. */
export function defaultHomeForProduct(product: string | null | undefined): string {
  if (product === "hospital") return "/hms";
  if (product === "distribution") return "/dist";
  return "/app";
}
