# Medoro HMIS — Release & rollback

## Release package
```
release-1.4.0/
  images.tar            # docker save medoro/app:1.4.0 medoro/migrate:1.4.0
  migrations/…          # informational copy
  RELEASE_NOTES.md
  sbom.spdx.json        # software bill of materials
  manifest.signed.json  # Ed25519-signed manifest: version, channel, minFromVersion, migrationHead,
                        # destructiveMigration, securityFix, rollback, SHA-256 of every file
```
Sign (Medoro's offline release machine; the signing key never leaves it):
```bash
HMIS_RELEASE_SIGNING_KEY=… node scripts/hmis-release.mts pack release-1.4.0 manifest-input.json
```
Verify (hospital, online or from USB):
```bash
HMIS_RELEASE_PUBLIC_KEY=… node scripts/hmis-release.mts verify release-1.4.0
```
Any changed, missing or resized file fails verification (tested; also exercised by hand in this change).

## Gate (`planUpdate` in `release-manifest.ts`)
An update may run only if: newer than installed; installed ≥ `minFromVersion`; licence entitles updates **or** it is a security
release; a restore-tested backup exists (≤24 h; ≤2 h if `destructiveMigration`); a hospital administrator approved it; it is
scheduled in the future (hospital chooses a low-activity window). Nothing updates automatically.

## Apply
```bash
docker load -i images.tar
MEDORO_VERSION=1.4.0 docker compose -f infra/onprem/docker-compose.hospital.yml --env-file infra/onprem/.env up -d
```
`migrate` runs first; the app starts only if it succeeds.

## Rollback
1. Application-only release: set `MEDORO_VERSION` back and `up -d`.
2. With additive migrations: same — older app ignores new columns/tables.
3. With migrations that have down scripts (`scripts/rollback/*.down.sql`): stop app → apply down scripts in reverse order →
   previous version.
4. Destructive migration: restore the pre-update backup (that is why the gate demands a fresh, restore-tested one).

## Licence files
```bash
HMIS_LICENCE_SIGNING_KEY=… node scripts/hmis-release.mts licence-sign licence-input.json > licence.json
HMIS_LICENCE_PUBLIC_KEY=… node scripts/hmis-release.mts licence-check licence.json
```
Status: signing/verification/gating Working (unit + CLI); in-app updater UI and SBOM generation in CI are Missing.
