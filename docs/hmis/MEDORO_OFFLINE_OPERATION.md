# Medoro HMIS — Offline operation

On a hospital-owned deployment (models B/C/D) the application, database, storage, authentication and background jobs all run
on the hospital LAN. Losing the internet uplink does not stop them because none of them call Medoro.

## Works without internet (LAN only)
Staff login (local Argon2id/PIN + TOTP — TOTP is time-based, no network), patient registration, UHID, search, OPD, tokens,
doctor desk, notes, diagnosis, prescriptions, lab orders/results, radiology orders/reports, IPD, beds, nursing, OT, internal
pharmacy, billing and receipts (cash/card terminal/UPI QR), stores, local reports, audit, printing, barcodes.

## Needs internet (queued, not dropped)
SMS, email, WhatsApp, payment gateway, ABDM, insurer portals, cloud sync, update checks, remote support. Outbound events are
written to `HmsOutboxEvent` in the same transaction as the clinical/billing change and relayed by `src/server/cron.ts` with
retries when connectivity returns. Sensitive messages (results, bills) are re-validated before send; nothing is silently
discarded — failures stay visible in the command centre.

## Licensing
`src/domain/hms/platform/hmis-licence.ts`:
- The licence file is verified **locally** with Medoro's public key. No call home.
- `clinicalOperations`, `staffLogin`, `dataExport` are always `true` — expired, missing or tampered licences included (tested).
- Expiry only (a) shows administrators a renewal notice from 30 days before, (b) after the grace period pauses *non-security*
  software updates. Security updates are always offered.
- Suspension/termination is a contractual process with notice; there is no remote kill switch.

## Hybrid sync rules
See [Hybrid deployment](MEDORO_HYBRID_DEPLOYMENT.md): idempotent batches, append-only clinical rows, conflicts to review —
signed notes, verified results and posted payments are never overwritten by sync.

## Patient portal
Works on the hospital network. Access from outside needs a separately exposed host or VPN and will not work during a full
internet outage.

## Status
| Item | Status |
|---|---|
| Local app/DB/storage | Working (same stack as LAN pharmacy installs) |
| Licence never blocks care | Working (unit tests) |
| Outbox queue/retry | Partial (relay exists; per-channel re-validation rules Needs validation) |
| Offline test on a disconnected server | Needs validation (manual step 5 in installation guide) |
