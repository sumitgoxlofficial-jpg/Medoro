# Medoro HMIS — Data migration from an existing HMIS

## Principles
Imported is not the same as correct. Every critical dataset needs hospital review and written sign-off. Keep source
provenance: each imported row records the source system and source id (store in the row's notes/metadata field or a mapping
table) and the import batch.

## Order of loading
1. Masters: departments, wards/beds, doctors, staff/roles, tariffs, lab catalogue, formulary.
2. Patients with **UHID mapping** (old MRN → new UHID; keep old MRN as an identifier on the patient).
3. Duplicate review: run the existing weighted duplicate scoring; merges only through `PatientMergeRequest` approval.
4. Historical encounters, diagnoses, prescriptions, lab and radiology results — imported as *signed historical* records with
   original author name, timestamp and `source` marked; never re-signed by the importer.
5. Documents (PDF/images) with checksums.
6. Opening financial balances (patient deposits/outstanding) as opening entries, not invoices.

## Process
| Step | Tooling today | Status |
|---|---|---|
| Templates (CSV/XLSX) | pharmacy importer pattern (`src/lib/xlsx.ts`, validate-all-before-save) | Partial — HMS templates Missing |
| Field mapping, validation, error report | same pattern | Partial |
| Trial import into a scratch database | restore-to-test-copy mechanism | Partial |
| Reconciliation report (counts, sums per category) | — | Missing |
| Cutover: freeze old system → final delta → verify → go-live | runbook below | Documented |
| Rollback | keep old system read-only for ≥90 days; Medoro restore point before import | Documented |

## Cutover runbook
T-14 trial import + review · T-7 sign-off of masters and patients · T-1 freeze registrations in old system after close ·
T0 final delta, reconciliation, sign-off by MS and finance · go-live · T+90 decommission old system after export archive.
