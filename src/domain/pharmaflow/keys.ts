import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Digest for stored access keys (connector API keys, display keys). The keys themselves are 144–192-bit random strings,
 * never user-chosen passwords, so a keyed HMAC-SHA256 with the server secret is the right primitive: a leaked database
 * row cannot be turned back into a usable key without the server's secret, and the lookup stays an indexed equality.
 */
export function keyDigest(key: string): string {
  const pepper = process.env.HOST_KEY || process.env.SESSION_SECRET || "";
  return createHmac("sha256", pepper).update(key).digest("hex");
}

/** Constant-time comparison of a presented key against a stored digest. */
export function keyMatches(key: string | null | undefined, storedDigest: string | null | undefined): boolean {
  if (!key || !storedDigest) return false;
  const a = Buffer.from(keyDigest(key)), b = Buffer.from(storedDigest);
  return a.length === b.length && timingSafeEqual(a, b);
}
