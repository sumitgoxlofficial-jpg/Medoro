/**
 * Signed, verifiable HMIS release manifests and update gating.
 *
 * A release (online or offline USB package) ships `manifest.json` + `manifest.sig`. The hospital
 * server verifies the Ed25519 signature with Medoro's release public key, checks every artifact's
 * SHA-256, checks compatibility with the installed version / database migration, and only then
 * lets an administrator schedule it. Nothing here installs automatically.
 */
import { createHash, sign, verify, createPrivateKey, createPublicKey, type KeyObject } from "node:crypto";

export type ReleaseArtifact = { path: string; sha256: string; bytes: number };

export type ReleaseManifest = {
  v: 1;
  product: "medoro-hmis";
  version: string; // semver
  channel: "stable" | "lts" | "security";
  releasedAt: string;
  /** Lowest installed version that may upgrade directly to this one. */
  minFromVersion: string;
  /** Last migration directory name contained in this release. */
  migrationHead: string;
  /** True if any migration is not reversible by a down script; requires a verified backup first. */
  destructiveMigration: boolean;
  securityFix: boolean;
  notes: string;
  rollback: { toVersion: string; instructions: string };
  artifacts: ReleaseArtifact[];
};

export type SignedManifest = { manifest: string; sig: string };

function keyOf(raw: string, kind: "private" | "public"): KeyObject {
  const s = raw.trim();
  if (s.includes("-----BEGIN")) return kind === "private" ? createPrivateKey(s) : createPublicKey(s);
  const der = Buffer.from(s, "base64");
  return kind === "private" ? createPrivateKey({ key: der, format: "der", type: "pkcs8" }) : createPublicKey({ key: der, format: "der", type: "spki" });
}

export const sha256Hex = (data: Buffer | string) => createHash("sha256").update(data).digest("hex");

export function signManifest(m: ReleaseManifest, privateKey: string): SignedManifest {
  const body = Buffer.from(JSON.stringify(m));
  return { manifest: body.toString("base64url"), sig: sign(null, body, keyOf(privateKey, "private")).toString("base64url") };
}

const SEMVER = /^(\d+)\.(\d+)\.(\d+)$/;

export function compareSemver(a: string, b: string): number {
  const x = SEMVER.exec(a), y = SEMVER.exec(b);
  if (!x || !y) throw new Error(`Not a semver version: ${!x ? a : b}`);
  for (let i = 1; i <= 3; i++) {
    const d = Number(x[i]) - Number(y[i]);
    if (d) return Math.sign(d);
  }
  return 0;
}

export function verifyManifest(s: unknown, publicKey: string): ReleaseManifest | null {
  if (!s || typeof s !== "object") return null;
  const { manifest, sig } = s as Partial<SignedManifest>;
  if (typeof manifest !== "string" || typeof sig !== "string") return null;
  const body = Buffer.from(manifest, "base64url");
  try {
    if (!verify(null, body, keyOf(publicKey, "public"), Buffer.from(sig, "base64url"))) return null;
    const m = JSON.parse(body.toString("utf8")) as ReleaseManifest;
    if (m?.v !== 1 || m.product !== "medoro-hmis" || !SEMVER.test(m.version) || !SEMVER.test(m.minFromVersion)) return null;
    if (!Array.isArray(m.artifacts) || m.artifacts.some((a) => !/^[0-9a-f]{64}$/.test(a.sha256) || a.path.includes(".."))) return null;
    return m;
  } catch {
    return null;
  }
}

/** Checks every artifact against a file reader (fs in the installer, a Map in tests). */
export function verifyArtifacts(m: ReleaseManifest, read: (path: string) => Buffer | null): { ok: boolean; problems: string[] } {
  const problems: string[] = [];
  for (const a of m.artifacts) {
    const data = read(a.path);
    if (!data) problems.push(`${a.path}: missing`);
    else if (data.length !== a.bytes) problems.push(`${a.path}: size ${data.length} ≠ ${a.bytes}`);
    else if (sha256Hex(data) !== a.sha256) problems.push(`${a.path}: checksum mismatch`);
  }
  return { ok: problems.length === 0, problems };
}

export type UpdatePlanInput = {
  installedVersion: string;
  manifest: ReleaseManifest;
  /** Age of the newest backup whose test-restore passed, in hours; null if none. */
  verifiedBackupAgeHours: number | null;
  /** Licence capability (hmis-licence.ts); security releases are always allowed. */
  updatesEntitled: boolean;
  approvedBy: string | null;
  scheduledFor: Date | null;
  now: Date;
};

export type UpdatePlan = { allowed: boolean; reasons: string[] };

/**
 * Decides whether an update may run. Never auto-approves: an administrator must approve and
 * schedule it, and the schedule must be in the future (outside clinical peak is a hospital policy
 * documented in MEDORO_RELEASE_AND_ROLLBACK.md).
 */
export function planUpdate(i: UpdatePlanInput): UpdatePlan {
  const r: string[] = [];
  const m = i.manifest;
  if (compareSemver(m.version, i.installedVersion) <= 0) r.push(`Version ${m.version} is not newer than installed ${i.installedVersion}.`);
  if (compareSemver(i.installedVersion, m.minFromVersion) < 0) r.push(`Upgrade from ${i.installedVersion} needs ${m.minFromVersion} or later first.`);
  if (!i.updatesEntitled && !m.securityFix) r.push("Licence renewal is required for non-security updates.");
  const backupLimit = m.destructiveMigration ? 2 : 24;
  if (i.verifiedBackupAgeHours === null || i.verifiedBackupAgeHours > backupLimit) {
    r.push(`A restore-tested backup newer than ${backupLimit} h is required before this update.`);
  }
  if (!i.approvedBy) r.push("A hospital administrator must approve the update.");
  if (!i.scheduledFor) r.push("The update must be scheduled.");
  else if (i.scheduledFor.getTime() < i.now.getTime()) r.push("The scheduled time is in the past.");
  return { allowed: r.length === 0, reasons: r };
}
