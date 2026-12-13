# MEDORO PharmaFlow — Phase 1: Repository Audit & Implementation Plan

_One Prescription. One Connected Journey._

This document records what the Medoro repository already provides, what PharmaFlow reuses, what it extends and what it
adds. It is the contract for every later phase: nothing listed under **Reuse** is duplicated.

## 1. Existing architecture (as found)

| Area | What exists | Where |
| --- | --- | --- |
| Framework | Next.js 16 App Router, React 19, TypeScript, Tailwind 4, Lucide icons | `package.json`, `src/app` |
| Database | PostgreSQL 16 through Prisma 6 (`prisma/schema.prisma`, 6,900 lines, ~380 models); SQL migrations under `prisma/migrations`; money stored as BigInt paise; append-only tables guarded by DB triggers | `prisma/` |
| Tenancy | `Tenant` (one per hospital group or pharmacy, `product` = pharmacy / distribution / hospital) → `Branch` (inventory location) → `HospitalOrganization` → `Hospital` → `HospitalDepartment`. Every operational row carries `tenantId`; RLS policy generator exists (`src/server/rls.ts`) | `prisma/schema.prisma` |
| Authentication | Cookie sessions (`Session`), password + PIN + OTP + Google OIDC, optional TOTP MFA, rate-limited sign-in, read-only support sessions | `src/server/auth.ts`, `src/server/context.ts` |
| Authorisation | Retail permissions (`sale`, `disc`, …) plus an HMS layer: 48 `hms.*` permissions, role templates, per-user grants/revokes, hospital/department ABAC scope and break-glass (`authorizeHospitalScope`) | `src/domain/hms/permissions.ts`, `src/domain/hms/context.ts` |
| Patient master | `Patient` with UHID, ABHA, allergies, consents, family access, merge requests, immutable `PatientRecordAccessLog` | `src/domain/hms/patient` |
| Doctors & OPD | `DoctorProfile`, `DoctorSchedule`, `OpdAppointment`, `OpdQueueToken` (per-department daily sequence via `Sequence` upsert) | `src/domain/hms/opd`, `doctor` |
| Consultation & e-Rx | `ClinicalEncounter`, `ClinicalNoteVersion`, `PrescriptionOrder` (+ `PrescriptionLine`), signing via `createPrescription(signNow)` and `signAndCompleteEncounter` which set `status = sent_to_pharmacy` | `src/domain/hms/encounter/service.ts` |
| Hospital pharmacy (v1) | `HospitalPharmacyDispense`, `DrugInteractionRule`, `ControlledMedicineLog`; `dispenseHospitalPrescription` allocates FEFO batches and bills through the retail `commitSale` engine | `src/domain/hms/pharmacy/service.ts` |
| Inventory | `Medicine` (HSN, GST, schedule, pack/loose units), `Batch` (expiry, qtyAvailable, cost, MRP), append-only `StockMovement` ledger, purchase orders, GRN, returns, recalls, transfers, FEFO helpers | `src/domain/inventory` |
| Billing | Retail `Sale` / `SaleItem` / `Payment` / GST vouchers (`commitSale`, idempotent, row-locked). Hospital `HospitalInvoice` / `HospitalInvoiceLine` / `HospitalPayment` with Razorpay order, checkout verification and webhook settlement | `src/domain/sales/service.ts`, `src/domain/hms/billing/service.ts`, `src/domain/system/razorpay.ts` |
| Events & jobs | `HmsOutboxEvent` transactional outbox drained by `hmsOutboxTick`; shared scheduler `tick()` runs every minute (in-process on self-hosted, host cron on Vercel) | `src/domain/hms/outbox.ts`, `src/server/cron.ts` |
| Realtime | Postgres `NOTIFY medoro_change` triggers → `/api/events` server-sent events → `useLive()` refreshes staff screens | `src/server/live.ts`, `src/components/shell/use-live.ts` |
| Notifications | `HmsNotification` (email / SMS / WhatsApp) queued inside the transaction, dispatched by the outbox; Meta WhatsApp Cloud API client (`graph()`), per-tenant `Integration` row with sealed token, opt-out registry, webhook signature verification | `src/domain/hms/notifications.ts`, `src/domain/hms/whatsapp/automation.ts`, `src/domain/comms` |
| Audit | Hash-chained `AuditEvent` (`writeAudit`), append-only | `src/server/audit.ts` |
| Security | CSP with nonces, CSRF origin check, rate-limit buckets, sealed secrets (`vault.ts`), hospital-owned domain routing with portal path allow-lists | `src/server/security-headers.ts`, `src/server/ratelimit.ts`, `src/domain/hms/platform` |
| Deployment | Dockerfile (multi-stage, migrate job), docker-compose (Postgres + migrate + app + Caddy), Vercel/Supabase and Render guides, on-premise & hybrid docs | root, `docs/hmis` |
| Tests | Vitest unit tests next to code, DB integration tests in `tests/integration` (CI runs them against Postgres 16), Playwright e2e | `vitest.config.mts`, `.github/workflows/ci.yml` |
| Super admin | Medoro staff console (`src/staff`, `StaffUser`) with licensing, customers, support grants | `src/staff` |

## 2. Gaps PharmaFlow closes

The existing hospital pharmacy screen is a single dispense form: a pharmacist picks a signed prescription, allocates
batches and bills in one step. There is no:

- automatic hand-over of a finalised prescription into a pharmacy work queue (the status flips to `sent_to_pharmacy`,
  nothing is created on the pharmacy side);
- prescription versioning or amendment control;
- patient booking (now / later today / tomorrow), slots, capacity, rescheduling, no-show handling;
- pharmacy queue engine, tokens, counters, counter console, waiting-area display, kiosk;
- verification → preparation → ready → dispense state machine with separate billing/payment state;
- stock reservation (two orders can still plan the same units until one bills);
- patient tracking link, WhatsApp booking links, ready notifications, reminders;
- pharmacy-specific configuration (branches, counters, categories, slots, notification templates, payment policy);
- external HMIS connectors or an authorised manual prescription entry;
- pharmacy analytics.

## 3. Decisions

1. **One codebase, two modes.** Mode B (integrated) is the natural fit: this repository _is_ Medoro HMIS. Mode A
   (standalone) is the same deployment with a hospital tenant whose prescriptions arrive through the external connector
   (`POST /api/v1/prescriptions/sync`, FHIR R4 `MedicationRequest` bundles, or authorised manual entry) instead of the
   Doctor Desk. No duplicate patient, doctor, prescription, inventory or billing tables are created.
2. **Reuse the inventory ledger.** Stock is still `Batch` + `StockMovement`; PharmaFlow adds `PfStockReservation`
   (reserved units) and computes _available = qtyAvailable − active reservations_ under a row lock. Stock is deducted
   only by the dispensing transaction, through the existing `commitSale` engine (FEFO, GST invoice, voucher, H1 register).
3. **Reuse hospital billing.** The patient bill is a `HospitalInvoice` with `billingType = "pharmacy"` and one line per
   medicine; payments are `HospitalPayment` rows (cash / UPI / card / credit / Razorpay). Payment and dispensing are
   separate states; the gateway is verified server-side with the existing `rzpConfirm` + webhook path.
4. **Reuse the outbox and scheduler.** Prescription hand-over, notifications, reminders, slot expiry, no-show detection
   and delay alerts run as `HmsOutboxEvent` entries and new `pharmaFlowTick` jobs inside the shared `tick()`.
5. **Reuse realtime.** New tables get the `medoro_notify_change` trigger; staff screens use `useLive()`. Patient
   tracking and the TV display, which have no staff session, get token-scoped SSE endpoints with polling fallback.
6. **Reuse notifications.** `HmsNotification` gains pharmacy event types; the WhatsApp service gains template sends,
   per-pharmacy templates and the existing opt-out handling. SMS and the web link remain the fallback.
7. **Permissions** are added to the HMS layer (`hms.pharmaflow.*`) with role templates for Pharmacy Manager, Billing
   Operator and Helpdesk, and enforced in services, never only in the UI.
8. **Routes** follow the brief exactly (`/pharmacy/dashboard`, `/pharmacy/counters/[id]`, `/pharmacy/display/[id]`,
   `/pharmacy/kiosk/[id]`, `/pharmacy/admin`, `/pharmacy/track/[secureId]`) in a dedicated route group with its own
   shell, next to the existing `/pharmacy` marketing page. Versioned APIs live under `/api/v1/...`.

## 4. Reuse / extend / new matrix

| Capability | Reuse | Extend | New |
| --- | --- | --- | --- |
| Tenants, hospitals, departments, branches | ✔ | | |
| Users, roles, sessions, MFA | ✔ | HMS perms + 3 role templates | |
| Patient master, allergies, access log | ✔ | | |
| Doctor profiles | ✔ | | |
| Prescriptions | ✔ `PrescriptionOrder/Line` | version, source, transmission fields | `PrescriptionVersion` snapshots, amendment service |
| Prescription → pharmacy hand-over | | outbox event on sign | `receivePrescription` (idempotent), connectors |
| Inventory | ✔ Batch / StockMovement / FEFO | | `PfStockReservation` |
| Billing | ✔ HospitalInvoice / Payment / Razorpay | export settlement helper, `pharmacy` billing type | patient-facing payment endpoint |
| Dispensing | ✔ `commitSale`, H1 register, dispense record | | dispensing gate on order state + payment policy |
| Notifications | ✔ HmsNotification, WhatsApp, SMS, outbox | pharmacy events, template sends | `PfMessageTemplate` |
| Realtime | ✔ NOTIFY → SSE | triggers on new tables | token-scoped SSE |
| Audit | ✔ writeAudit, access log | | `PfOrderEvent` (state transitions, queue actions) |
| Scheduler | ✔ `tick()` | `pharmaFlowTick` | reminders, expiry, no-show, delay jobs |
| Configuration | | | `PfPharmacy`, `PfCounter`, `PfQueueCategory`, `PfStaffAssignment`, `PfCollectionSlot` |
| Orders & queue | | | `PfOrder`, `PfOrderItem`, `PfBooking`, `PfQueueToken`, `PfPreparation` |
| Integrations | ✔ Integration (WhatsApp) | | `PfIntegrationConnection`, `PfIntegrationEvent` |

## 5. Implementation sequence

Phase 2 database & core (schema, migration, state machine, booking engine, slot reservation, queue engine, events) →
Phase 3 doctor/prescription integration → Phase 4 patient booking & tracking → Phase 5 workstations → Phase 6
inventory & billing → Phase 7 communication, display, kiosk → Phase 8 administration & analytics → Phase 9 tests,
docs, readiness report. Each phase lands with its tests in `src/domain/pharmaflow/*.test.ts` (unit) and
`tests/integration/pharmaflow-*.test.ts` (database).
