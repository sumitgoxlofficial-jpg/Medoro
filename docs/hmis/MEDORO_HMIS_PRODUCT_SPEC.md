# Medoro HMIS — Product specification

**One Medoro HMIS. Every hospital. Complete functionality. Independent operations. Securely isolated data.**

## Principles
- Every partner hospital receives the complete HMIS. No basic/premium tiers for clinical or administrative modules.
  Differences come from configuration, roles, departments, workflows, branding, integrations and deployment.
- One codebase, one release process; no hospital forks.
- Hospitals may run on Medoro cloud, their own server, their own data centre/private cloud, or hybrid.
- Core operations run on the hospital LAN without internet (see [Offline operation](MEDORO_OFFLINE_OPERATION.md)).
- Medoro is an information system. It does not diagnose, prescribe, or adjust doses. AI features only draft text for a
  clinician to review (`AiAssistanceLog` records each use).
- Signed clinical notes, verified results, authorised prescriptions and posted payments are never edited in place:
  amendments/reversals with reason and author.

## Users
Medoro platform admins; hospital admins; doctors; nurses; lab, radiology, pharmacy, billing/cashier, TPA, stores, MRD, HR
staff; patients (portal). Role defaults: `HMS_ROLE_DEFAULTS` in `src/domain/hms/permissions.ts`; see the
[RBAC matrix](MEDORO_RBAC_PERMISSION_MATRIX.md).

## Modules
The module list in the master brief (§8.1–8.21) is the scope. Current status per module is in the
[inventory](MEDORO_IMPLEMENTATION_ROADMAP.md#2-hmis-module-inventory); this document does not repeat it so the two cannot drift.

## Portals
| Portal | Typical host | Serves |
|---|---|---|
| HMIS (staff) | `hmis.<hospital>` | everything under `/hms` |
| Staff | `staff.<hospital>` | same as HMIS (separate host for policy, e.g. VPN-only) |
| Patient | `patient.<hospital>` | `/hospital/*`, `/api/public/hospital/*` only |
| Appointments | `appointments.<hospital>` | pre-registration / booking only |
Enforced in `src/proxy.ts` via `portalAllowsPath`.

## MIS KPI definitions
A KPI may only be shown as accurate when its source data passes the listed check.

| KPI | Calculation | Source | Period | Data check |
|---|---|---|---|---|
| OPD volume | count of `OpdAppointment` with status checked-in/completed + walk-in tokens | OPD | day/month | tokens without appointment counted once |
| Avg waiting time | mean(consultation start − check-in) | `OpdQueueToken` | day | exclude tokens missing either timestamp |
| Bed occupancy % | occupied bed-days ÷ available bed-days × 100 | `HospitalBed`, `IpdAdmission` | day/month | beds marked out-of-service excluded |
| ICU occupancy % | as above, ICU wards only | same | day | ward type = ICU |
| ALOS | Σ(discharge − admission) ÷ discharges | `IpdAdmission` | month | discharged only |
| Lab TAT | median(verified − collected) | `LabSample`, `LabResultVersion` | day | unverified excluded, shown separately |
| Radiology TAT | median(report verified − study done) | `RadiologyStudy` | day | |
| OT utilisation % | booked-and-used minutes ÷ scheduled session minutes | `OtSchedule` | week | cancelled cases excluded from numerator |
| Revenue | Σ posted payments − refunds | `HospitalPayment` | day/month | reversals netted, never deleted |
| Outstanding | Σ invoice balance | `HospitalInvoice` | as of date | |
| TPA claims | count & value by status | `InsuranceClaim` | month | |
