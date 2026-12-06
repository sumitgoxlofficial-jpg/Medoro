# Medoro HMS — REST API & Integration Documentation

**Base Path:** `/api/hms/v1` (all routes enforce authenticated session/cookie via `hmsApi()`, returning `401` when unauthenticated, `403` on RBAC/ABAC denial, `400` on validation errors).

---

## 1. Organization, IAM & Audit (`/api/hms/v1/org`)
- `GET /api/hms/v1/org` — Returns hospital organization overview for any authenticated HMS member.
- `GET /api/hms/v1/org?view=staff` — Returns staff directory, active invites, tenant roles, and ABAC hospital scopes (`hms.hospital.manage`).
- `POST /api/hms/v1/org` (`action` discriminator):
  - `bootstrap` (default): Initialize `HospitalOrganization` + first `Hospital`.
  - `grant_access`: Assign `UserHospitalAccess` (`hospitalId`, `scopeType`, `departmentIds`, `canBreakGlass`).
  - `invite_staff`: Provision invite code for any of the 12 `HMS_ROLE_OPTIONS` (`hms.hospital.manage`).
  - `update_member`: Change role, suspend/reactivate user, or revoke active sessions (`tokenVersion++`).
  - `set_permission`: Grant/revoke individual `HMS_PERMS` overrides (blocks privilege escalation on governance rights unless caller holds `hms.org.manage`).
  - `upsert_role`: Create/update custom HMS roles with tailored `hms.*` permissions (`hms.org.manage`).
  - `update_hospital`: Update hospital unit name, city, bed capacity, and active flag.

## 2. Clinical & Diagnostic Modules (`/api/hms/v1/**`)
- **Hospitals & Departments:** `/api/hms/v1/hospitals`, `/api/hms/v1/departments`, `/api/hms/v1/break-glass`, `/api/hms/v1/audit`
- **Patients & EHR:** `/api/hms/v1/patients` (search/register + weighted duplicate detection), `/api/hms/v1/patients/[id]/allergies`, `/api/hms/v1/patients/[id]/history`, `/api/hms/v1/patients/[id]/consent`, `/api/hms/v1/patients/merge`
- **Doctors & OPD:** `/api/hms/v1/doctors`, `/api/hms/v1/doctors/[id]/schedules`, `/api/hms/v1/opd/slots`, `/api/hms/v1/opd/appointments`, `/api/hms/v1/opd/queue`
- **Encounters, Orders & e-Rx:** `/api/hms/v1/encounters`, `/api/hms/v1/encounters/[id]/notes`, `/api/hms/v1/encounters/[id]/prescriptions`, `/api/hms/v1/encounters/[id]/orders`
- **LIS / Lab Diagnostics:** `/api/hms/v1/lis/catalog`, `/api/hms/v1/lis/orders`, `/api/hms/v1/lis/samples`, `/api/hms/v1/lis/results`, `/api/hms/v1/lis/qc`, `/api/hms/v1/lis/alerts`
- **Hospital Pharmacy:** `/api/hms/v1/pharmacy/dispense` (FEFO batch selection + Schedule H1/X/NDPS gate)
- **IPD, ICU & ER:** `/api/hms/v1/ipd/wards`, `/api/hms/v1/ipd/admissions`, `/api/hms/v1/ipd/rounds`, `/api/hms/v1/ipd/nursing`, `/api/hms/v1/emergency`
- **RIS / OT / Blood Bank:** `/api/hms/v1/ris`, `/api/hms/v1/ot`, `/api/hms/v1/blood-bank`
- **Billing, Beneficiaries & TPA:** `/api/hms/v1/billing` (`GET` overview; `POST` `kind`: `tariff_plan`, `service_item`, `beneficiary_rule`, `beneficiary`, `referral_auth`, `payment`, `claim`, `claim_status`, or invoice creation)
- **Payment Webhook:** `POST /api/razorpay/webhook` — HMAC-SHA256 verified Razorpay event handler supporting both retail SaaS orders and `HospitalInvoice` settlement via `notes.hmsInvoiceId` (idempotent by `referenceNo = paymentId`).
- **Stores, Support Services, Command & AI:** `/api/hms/v1/operations`, `/api/hms/v1/command-centre`, `/api/hms/v1/ai/assist`
- **Hybrid Sync:**
  - `GET /api/hms/v1/sync` — List registered nodes & batches (`hms.sync.manage`).
  - `GET /api/hms/v1/sync?mode=pull&nodeCode=...&sinceIso=...` — Pull incremental tenant HMS deltas and record heartbeat.
  - `POST /api/hms/v1/sync` (`kind: "push"` or node registration) — Apply validated sync updates transactionally while blocking offline updates to append-only clinical/financial ledgers.
