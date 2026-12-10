# Medoro HMIS — Hybrid deployment

Patient records, clinical data, databases and documents stay on hospital infrastructure. Selected services may be connected
to cloud endpoints, **each one explicitly approved**.

## Data-flow control (`HMIS_DATA_FLOWS`, default deny)
```json
{
  "telemetry.health": { "destination": "https://status.medoro.in/ingest", "purpose": "Deployment health (no patient data)",
                        "approvedBy": "it-head@hospital", "approvedAt": "2026-12-10" },
  "notify.sms":       { "destination": "https://api.sms-provider.example", "purpose": "Appointment reminders",
                        "approvedBy": "ms@hospital", "approvedAt": "2026-12-10" }
}
```
Rules (`src/domain/hms/platform/data-flow.ts`, unit-tested):
- Unknown flow names, or entries without destination/purpose/approvedBy/approvedAt, refuse to load.
- A flow not listed is denied.
- `sync.clinical` to any `*.medoro.in` host is refused even if configured; clinical replication may only target a
  hospital-controlled node.
- Telemetry is passed through `scrubTelemetry` (drops name/UHID/phone/diagnosis/notes/results/IP keys; masks emails, mobile
  numbers, 12–14 digit IDs in strings).
Admins see the effective decisions at `GET /api/hms/v1/platform`.

## Sync (`src/domain/hms/sync`, `infra/onprem/sync-worker.mjs`)
- Batches carry SHA-256 payload hashes and node codes; replays are idempotent.
- Rule `clinical_append_only`: clinical rows only insert; an incoming change to a signed/verified/posted row becomes a
  conflict for review.
- Gaps: conflict review UI and reconciliation report (roadmap phase 7).

Status: policy Working (unit); sync Partial; enforcement of `decideFlow` inside each outbound adapter is Partial.
