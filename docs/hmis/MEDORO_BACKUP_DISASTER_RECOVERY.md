# Medoro HMIS — Backup & disaster recovery

## Application backup (existing, shared with all Medoro products)
`src/domain/system/backup.ts` — every tenant table (catalogue-driven, so HMS tables are included) plus stored files, gzipped,
AES-256-GCM, key from the recovery kit (sealed on the server with `HOST_KEY`), read-back verification, optional Google Drive
copy, daily schedule with retries. Restore loads into a test copy first, takes a safety backup, then swaps in one transaction.
Details: [`docs/BACKUP_AND_RECOVERY.md`](../BACKUP_AND_RECOVERY.md).

## Database-level (hospital servers)
| Layer | Recommendation |
|---|---|
| PostgreSQL | nightly `pg_dump -Fc` + WAL archiving (`archive_mode=on`) for point-in-time recovery |
| Replica | streaming replica on a second server/site for models B/C ≥100 beds |
| Objects (MinIO) | `mc mirror` to a second disk/site nightly; versioning on |
| Encryption | backups encrypted (app backups always; `pg_dump` via `age`/`gpg` to a key the hospital holds) |
| Retention | 14 daily, 8 weekly, 12 monthly; legal record retention is a policy decision for the hospital |
| Off-site | at least one copy physically off-site or in the hospital's approved cloud |

## Targets (proposed defaults — the hospital sets its own)
| Size | RPO | RTO |
|---|---|---|
| ≤100 beds, single server + nightly + WAL | ≤15 min | ≤4 h |
| With streaming replica | ≤1 min | ≤30 min (manual promote) |

## A backup is valid only after a test restore
Monthly: restore the latest backup into a scratch database (`createdb medoro_restore_test; pg_restore …` or the in-app
"test copy" restore), run `prisma migrate status` and compare row counts of `Patient`, `ClinicalEncounter`,
`HospitalInvoice`, `HospitalPayment`, `AuditEvent` against production; record date/result/operator. The update gate in
`release-manifest.ts` refuses updates without a restore-tested backup (≤24 h, ≤2 h for destructive migrations).

## Recovery runbooks
1. **App server lost**: new host → install per on-prem guide → restore DB → copy `licence.json` → same `HOST_KEY` (or use the
   printed recovery kit).
2. **DB corruption**: stop app → PITR to just before the event on a new data dir → verify → switch.
3. **Ransomware**: isolate network → rebuild hosts from clean images → restore from off-site copy older than the intrusion →
   rotate all secrets/sessions (`tokenVersion` bump) → report per CERT-In directions.

Status: application backup Working (existing tests); WAL/replica scripts Missing (documented procedure only).
