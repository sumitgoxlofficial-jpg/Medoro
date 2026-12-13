import { createHash, scryptSync, timingSafeEqual } from "node:crypto";

/**
 * Digest for stored access keys (connector API keys, display keys). The keys are 144–192-bit random strings issued by
 * the server, never user-chosen passwords. They are stored as scrypt digests (N = 2^14, r = 8, p = 1) salted with a
 * value derived from the server secret, so a leaked database row cannot be turned back into a usable key, while the
 * digest stays deterministic for an indexed equality lookup. Cost ≈ 20 ms per check, well inside the rate limits.
 */
export function keyDigest(key: string): string {
  const pepper = process.env.HOST_KEY || process.env.SESSION_SECRET || "";
  const salt = createHash("sha256").update(`medoro-pharmaflow-key:${pepper}`).digest();
  return scryptSync(key, salt, 32, { N: 16384, r: 8, p: 1 }).toString("hex");
}

/** Constant-time comparison of a presented key against a stored digest. */
export function keyMatches(key: string | null | undefined, storedDigest: string | null | undefined): boolean {
  if (!key || !storedDigest) return false;
  const a = Buffer.from(keyDigest(key)), b = Buffer.from(storedDigest);
  return a.length === b.length && timingSafeEqual(a, b);
}
