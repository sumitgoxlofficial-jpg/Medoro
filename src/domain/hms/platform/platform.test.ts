import { describe, expect, it } from "vitest";
import { generateKeyPairSync } from "node:crypto";
import { allowedOrigins, domainVerificationToken, isValidHostname, normaliseHost, parseDomainConfig, portalAllowsPath, resolveRoute, verifyDomainTxt } from "./domain-routing";
import { capabilitiesFor, licenceState, signLicence, verifyLicence, type HmisLicence } from "./hmis-licence";
import { compareSemver, planUpdate, sha256Hex, signManifest, verifyArtifacts, verifyManifest, type ReleaseManifest } from "./release-manifest";
import { decideFlow, parseDataFlowConfig, scrubTelemetry } from "./data-flow";
import { CrossTenantError, assertExportIsolated, assertSameTenant, hostMatchesSession, onlyOwnTenant, scopedWhere } from "./tenant-guard";

function keys() {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  return {
    priv: privateKey.export({ format: "der", type: "pkcs8" }).toString("base64"),
    pub: publicKey.export({ format: "der", type: "spki" }).toString("base64"),
  };
}

describe("hospital domain routing", () => {
  const cfg = parseDomainConfig(
    "bgh=hmis.examplehospital.in, BGH=patient.examplehospital.in, BGH=www.examplehospital.in/hmis, CITY=hmis.cityhospital.org#staff",
  );

  it("validates hostnames strictly", () => {
    expect(isValidHostname("hmis.examplehospital.in")).toBe(true);
    for (const bad of ["localhost", "10.0.0.1", "*.x.in", "a..b.in", "-a.b.in", "x.in:443", "x.in/a"]) expect(isValidHostname(bad)).toBe(false);
    expect(normaliseHost("HMIS.ExampleHospital.in:443")).toBe("hmis.examplehospital.in");
    expect(normaliseHost("[::1]:3000")).toBeNull();
  });

  it("parses entries and infers portals", () => {
    expect(cfg).toHaveLength(4);
    expect(cfg[0]).toMatchObject({ hospital: "BGH", portal: "hmis" });
    expect(cfg[1].portal).toBe("patient");
    expect(cfg[2]).toMatchObject({ host: "www.examplehospital.in", basePath: "/hmis", portal: "hmis" });
    expect(cfg[3].portal).toBe("staff");
  });

  it("rejects malformed or conflicting config", () => {
    expect(() => parseDomainConfig("BGH=http://x.in")).toThrow();
    expect(() => parseDomainConfig("BGH=x.in#admin")).toThrow();
    expect(() => parseDomainConfig("A1=hmis.x.in, B1=hmis.x.in")).toThrow(/two hospitals/);
    expect(() => parseDomainConfig("A1=x.in/../etc")).toThrow();
  });

  it("resolves subdomain and path-based deployments; leaves the hospital website alone", () => {
    expect(resolveRoute(cfg, "hmis.examplehospital.in", "/hms")).toMatchObject({ hospital: "BGH", portal: "hmis", basePath: "" });
    expect(resolveRoute(cfg, "www.examplehospital.in", "/hmis/hms/opd")).toMatchObject({ basePath: "/hmis" });
    expect(resolveRoute(cfg, "www.examplehospital.in", "/about-us")).toBeNull();
    expect(resolveRoute(cfg, "www.examplehospital.in", "/hmisx")).toBeNull();
    expect(resolveRoute(cfg, "evil.example.com", "/hms")).toBeNull();
  });

  it("keeps staff routes out of the patient portal", () => {
    expect(portalAllowsPath("patient", "/hospital/preregistration")).toBe(true);
    expect(portalAllowsPath("patient", "/hms/admin")).toBe(false);
    expect(portalAllowsPath("patient", "/api/hms/v1/org")).toBe(false);
    expect(portalAllowsPath("appointments", "/hms/billing")).toBe(false);
    expect(portalAllowsPath("hmis", "/hms/admin")).toBe(true);
  });

  it("lists only configured https origins", () => {
    expect(allowedOrigins(cfg)).toContain("https://patient.examplehospital.in");
    expect(allowedOrigins(cfg).every((o) => o.startsWith("https://"))).toBe(true);
  });

  it("verifies DNS TXT ownership tokens per hospital and host", () => {
    const secret = "x".repeat(24); // test-only, not a credential
    const t = domainVerificationToken(secret, "BGH", "hmis.examplehospital.in");
    expect(verifyDomainTxt(secret, "BGH", "hmis.examplehospital.in", [["v=spf1"], [t.slice(0, 20), t.slice(20)]])).toBe(true);
    expect(verifyDomainTxt(secret, "CITY", "hmis.examplehospital.in", [[t]])).toBe(false);
    expect(() => domainVerificationToken("short", "BGH", "x.in")).toThrow();
  });
});

describe("offline HMIS licence", () => {
  const k = keys();
  const base: HmisLicence = { v: 1, product: "medoro-hmis", licenceId: "L1", hospitalCode: "BGH", hospitalName: "Example", deployment: "onprem", issuedAt: "2026-01-01T00:00:00Z", validUntil: "2026-12-31", graceDays: 30 };

  it("verifies signature offline and rejects tampering", () => {
    const s = signLicence(base, k.priv);
    expect(verifyLicence(s, k.pub)?.hospitalCode).toBe("BGH");
    const tampered = { ...s, licence: Buffer.from(JSON.stringify({ ...base, validUntil: "2099-12-31" })).toString("base64url") };
    expect(verifyLicence(tampered, k.pub)).toBeNull();
    expect(verifyLicence(s, keys().pub)).toBeNull();
  });

  it("never blocks clinical operations, whatever the licence state", () => {
    const s = signLicence(base, k.priv);
    const states = [
      licenceState(s, k.pub, new Date("2026-06-01")),
      licenceState(s, k.pub, new Date("2027-01-10")),
      licenceState(s, k.pub, new Date("2028-01-01")),
      licenceState(null, k.pub, new Date()),
      licenceState({ licence: "x", sig: "y" }, k.pub, new Date()),
      licenceState(s, undefined, new Date()),
    ];
    expect(states.map((x) => x.status)).toEqual(["valid", "grace", "expired", "missing", "invalid", "invalid"]);
    for (const st of states) {
      const c = capabilitiesFor(st);
      expect(c.clinicalOperations && c.staffLogin && c.dataExport).toBe(true);
    }
    expect(capabilitiesFor(states[2]).softwareUpdates).toBe(false);
    expect(capabilitiesFor(states[1]).softwareUpdates).toBe(true);
  });

  it("warns 30 days before expiry", () => {
    const st = licenceState(signLicence(base, k.priv), k.pub, new Date("2026-12-20T12:00:00+05:30"));
    expect(st.status).toBe("valid");
    expect(st.notice).toMatch(/renews in 11 day/);
  });
});

describe("signed release manifests", () => {
  const k = keys();
  const app = Buffer.from("app-bundle");
  const mig = Buffer.from("migration.sql");
  const m: ReleaseManifest = {
    v: 1, product: "medoro-hmis", version: "1.4.0", channel: "stable", releasedAt: "2026-12-01T00:00:00Z", minFromVersion: "1.2.0",
    migrationHead: "20270201000000_x", destructiveMigration: false, securityFix: false, notes: "n",
    rollback: { toVersion: "1.3.2", instructions: "restore backup" },
    artifacts: [{ path: "app.tar", sha256: sha256Hex(app), bytes: app.length }, { path: "migrations.tar", sha256: sha256Hex(mig), bytes: mig.length }],
  };
  const files = new Map([["app.tar", app], ["migrations.tar", mig]]);

  it("verifies signature and artifact integrity", () => {
    const signed = signManifest(m, k.priv);
    const v = verifyManifest(signed, k.pub)!;
    expect(v.version).toBe("1.4.0");
    expect(verifyArtifacts(v, (p) => files.get(p) ?? null).ok).toBe(true);
    const bad = verifyArtifacts(v, (p) => (p === "app.tar" ? Buffer.from("app-bundlX") : files.get(p) ?? null));
    expect(bad.problems).toEqual(["app.tar: checksum mismatch"]);
    expect(verifyManifest({ ...signed, sig: signManifest({ ...m, version: "9.9.9" }, k.priv).sig }, k.pub)).toBeNull();
  });

  it("rejects path traversal in artifacts", () => {
    const evil = signManifest({ ...m, artifacts: [{ path: "../etc/passwd", sha256: "a".repeat(64), bytes: 1 }] }, k.priv);
    expect(verifyManifest(evil, k.pub)).toBeNull();
  });

  it("requires approval, schedule, backup and compatibility", () => {
    const now = new Date("2026-12-10T10:00:00Z");
    const ok = planUpdate({ installedVersion: "1.3.2", manifest: m, verifiedBackupAgeHours: 3, updatesEntitled: true, approvedBy: "admin", scheduledFor: new Date("2026-12-11T01:00:00Z"), now });
    expect(ok).toEqual({ allowed: true, reasons: [] });
    const no = planUpdate({ installedVersion: "1.1.0", manifest: { ...m, destructiveMigration: true }, verifiedBackupAgeHours: 5, updatesEntitled: false, approvedBy: null, scheduledFor: null, now });
    expect(no.allowed).toBe(false);
    expect(no.reasons).toHaveLength(5);
    const sec = planUpdate({ installedVersion: "1.3.2", manifest: { ...m, securityFix: true }, verifiedBackupAgeHours: 1, updatesEntitled: false, approvedBy: "a", scheduledFor: new Date("2026-12-11"), now });
    expect(sec.allowed).toBe(true);
    expect(compareSemver("1.10.0", "1.9.9")).toBe(1);
  });
});

describe("hybrid data-flow policy", () => {
  it("denies everything by default", () => {
    expect(decideFlow(parseDataFlowConfig(undefined), "telemetry.health").allowed).toBe(false);
  });

  it("requires documented purpose and approval, and never syncs clinical data to Medoro central", () => {
    expect(() => parseDataFlowConfig(JSON.stringify({ "telemetry.health": { destination: "https://x.medoro.in" } }))).toThrow(/purpose/);
    expect(() => parseDataFlowConfig(JSON.stringify({ "patients.all": {} }))).toThrow(/Unknown/);
    const approved = { purpose: "p", approvedBy: "admin", approvedAt: "2026-12-01" };
    const cfg = parseDataFlowConfig(JSON.stringify({
      "telemetry.health": { destination: "https://status.medoro.in/ingest", ...approved },
      "sync.clinical": { destination: "https://api.medoro.in/sync", ...approved },
    }));
    expect(decideFlow(cfg, "telemetry.health").allowed).toBe(true);
    expect(decideFlow(cfg, "sync.clinical").allowed).toBe(false);
    const own = parseDataFlowConfig(JSON.stringify({ "sync.clinical": { destination: "https://dr.examplehospital.in/sync", ...approved } }));
    expect(decideFlow(own, "sync.clinical").allowed).toBe(true);
  });

  it("scrubs personal and clinical data from telemetry", () => {
    const out = scrubTelemetry({ version: "1.4.0", uhid: "BGH-1", patient: { name: "A" }, error: "fail for a@b.in 9876543210 123456789012", nested: [{ diagnosis: "x", diskPct: 40 }] });
    expect(out).toEqual({ version: "1.4.0", error: "fail for [email] [phone] [id]", nested: [{ diskPct: 40 }] });
  });
});

describe("tenant isolation guards", () => {
  const ctxA = { tenantId: "tenant-A" };
  it("denies reading another hospital's row as not found", () => {
    expect(assertSameTenant(ctxA, { tenantId: "tenant-A", id: 1 }, "Patient").id).toBe(1);
    expect(() => assertSameTenant(ctxA, { tenantId: "tenant-B" }, "Patient")).toThrow(CrossTenantError);
    expect(() => assertSameTenant(ctxA, null, "Patient")).toThrow("Patient not found");
  });
  it("forces client-supplied tenant ids to match the session", () => {
    expect(scopedWhere(ctxA, { uhid: "1" })).toEqual({ uhid: "1", tenantId: "tenant-A" });
    expect(scopedWhere(ctxA, { tenantId: "tenant-B" }).tenantId).toBe("__cross_tenant_denied__");
  });
  it("filters lists and aborts mixed exports", () => {
    expect(onlyOwnTenant(ctxA, [{ tenantId: "tenant-A" }, { tenantId: "tenant-B" }])).toHaveLength(1);
    expect(() => assertExportIsolated(ctxA, [{ tenantId: "tenant-A" }, { tenantId: "tenant-B" }])).toThrow(CrossTenantError);
  });
  it("rejects a session used on another hospital's domain", () => {
    expect(hostMatchesSession("BGH", ["bgh"])).toBe(true);
    expect(hostMatchesSession("CITY", ["BGH"])).toBe(false);
    expect(hostMatchesSession(null, ["BGH"])).toBe(true);
  });
});
