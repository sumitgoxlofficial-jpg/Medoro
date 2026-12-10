#!/usr/bin/env node
// Medoro HMIS release & licence tool. Runs on Node 22.18+ (built-in TypeScript type stripping), no build step.
//
//   node scripts/hmis-release.mts keys                         # new Ed25519 pair (release or licence signing)
//   node scripts/hmis-release.mts pack <dir> <manifest-input.json>
//        signs <dir>/manifest.signed.json with HMIS_RELEASE_SIGNING_KEY; input holds every manifest field except artifacts
//   node scripts/hmis-release.mts verify <dir>                 # checks signature + every artifact with HMIS_RELEASE_PUBLIC_KEY
//   node scripts/hmis-release.mts licence-sign <licence.json>  # prints the signed licence (HMIS_LICENCE_SIGNING_KEY)
//   node scripts/hmis-release.mts licence-check <signed.json>  # offline status with HMIS_LICENCE_PUBLIC_KEY
//
// The signing keys stay on Medoro's offline release machine. Hospitals only ever receive public keys.
import { generateKeyPairSync } from "node:crypto";
import { readFileSync, readdirSync, statSync, writeFileSync, existsSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { sha256Hex, signManifest, verifyArtifacts, verifyManifest, type ReleaseManifest } from "../src/domain/hms/platform/release-manifest.ts";
import { capabilitiesFor, licenceState, signLicence, type HmisLicence } from "../src/domain/hms/platform/hmis-licence.ts";

const MANIFEST = "manifest.signed.json";
const need = (name: string) => {
  const v = process.env[name];
  if (!v) { console.error(`${name} is not set`); process.exit(2); }
  return v;
};

function walk(dir: string, root = dir): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return walk(p, root);
    const rel = relative(root, p).split(sep).join("/");
    return rel === MANIFEST ? [] : [rel];
  });
}

const [cmd, a, b] = process.argv.slice(2);
switch (cmd) {
  case "keys": {
    const { privateKey, publicKey } = generateKeyPairSync("ed25519");
    console.log(`SIGNING_KEY=${privateKey.export({ format: "der", type: "pkcs8" }).toString("base64")}`);
    console.log(`PUBLIC_KEY=${publicKey.export({ format: "der", type: "spki" }).toString("base64")}`);
    break;
  }
  case "pack": {
    const dir = resolve(a);
    const input = JSON.parse(readFileSync(b, "utf8")) as Omit<ReleaseManifest, "artifacts">;
    const artifacts = walk(dir).sort().map((path) => {
      const data = readFileSync(join(dir, path));
      return { path, sha256: sha256Hex(data), bytes: data.length };
    });
    const signed = signManifest({ ...input, v: 1, product: "medoro-hmis", artifacts }, need("HMIS_RELEASE_SIGNING_KEY"));
    writeFileSync(join(dir, MANIFEST), JSON.stringify(signed, null, 2));
    console.log(`Signed ${artifacts.length} artifact(s) → ${join(dir, MANIFEST)}`);
    break;
  }
  case "verify": {
    const dir = resolve(a);
    const m = verifyManifest(JSON.parse(readFileSync(join(dir, MANIFEST), "utf8")), need("HMIS_RELEASE_PUBLIC_KEY"));
    if (!m) { console.error("Manifest signature INVALID"); process.exit(1); }
    const r = verifyArtifacts(m, (p) => (existsSync(join(dir, p)) ? readFileSync(join(dir, p)) : null));
    if (!r.ok) { console.error("Artifacts FAILED:\n  " + r.problems.join("\n  ")); process.exit(1); }
    console.log(`OK medoro-hmis ${m.version} (${m.channel}), ${m.artifacts.length} artifact(s), migration head ${m.migrationHead}${m.destructiveMigration ? ", DESTRUCTIVE migration: fresh verified backup required" : ""}`);
    break;
  }
  case "licence-sign": {
    const l = JSON.parse(readFileSync(a, "utf8")) as HmisLicence;
    console.log(JSON.stringify(signLicence({ ...l, v: 1, product: "medoro-hmis" }, need("HMIS_LICENCE_SIGNING_KEY")), null, 2));
    break;
  }
  case "licence-check": {
    const st = licenceState(JSON.parse(readFileSync(a, "utf8")), process.env.HMIS_LICENCE_PUBLIC_KEY, new Date());
    console.log(JSON.stringify({ status: st.status, hospital: st.licence?.hospitalCode ?? null, daysLeft: st.daysLeft, notice: st.notice, capabilities: capabilitiesFor(st) }, null, 2));
    break;
  }
  default:
    console.error("Usage: hmis-release.mts keys | pack <dir> <input.json> | verify <dir> | licence-sign <json> | licence-check <json>");
    process.exit(2);
}
