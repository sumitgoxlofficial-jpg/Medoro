# PharmaFlow — Security checklist

| Area | Control | Where |
| --- | --- | --- |
| Tenant isolation | every query filters by `tenantId`; `requirePharmacy` checks hospital scope; RLS enabled on new tables for the staged rollout | context.ts, migration |
| RBAC | `hms.pharmaflow.*` checked in services; UI only hides | permissions.ts, every service |
| Prescription authority | only signed prescriptions become orders; drafts never queue; amended versions supersede; dispensing checks the version | intake.ts, dispense.ts |
| Pharmacist verification | dispensing requires verified → prepared → ready; critical alerts need audited override | workflow.ts |
| Stock | deduction only in the dispensing transaction through `commitSale` (row locks); reservations under `FOR UPDATE` | dispense.ts, stock.ts |
| Payments | gateway results verified with Razorpay before recording; webhook idempotent; payment and dispensing are separate states | billing.ts |
| Patient tracking | 192-bit random tracking id, revocable (`trackingRevokedAt`); response has no UHID/phone/address, masked name; booking actions confirm mobile digits; IP rate limits | tracking.ts, booking.ts, ratelimit.ts |
| Public display | tokens and counter numbers only; needs display key or staff session | dashboard.ts |
| Connectors | API keys stored as HMAC-SHA256 digests keyed with the server secret, prefix shown; pausable; every message stored; rate-limited | admin.ts, intake.ts |
| WhatsApp | Meta webhook signature verified (existing); opt-outs honoured before every send; tokens sealed server-side | notify.ts, whatsapp/automation.ts |
| CSRF / headers | mutations require same-site Origin; CSP with nonces; Razorpay allowed only on checkout paths (`/pharmacy/track`) | csrf.ts, security-headers.ts |
| Audit | hash-chained `AuditEvent` for configuration, bills, payments, dispensing; append-only `PfOrderEvent`; `PatientRecordAccessLog` on order views and dispensing | throughout |
| Secrets | none in the client bundle; `.env.example` documents variables; nothing committed | — |
| Data minimisation | no Aadhaar or ID numbers stored by PharmaFlow; messages carry order number and link, not medicine lists | notify.ts |
| DPDP | consent and opt-out via existing HMS consent records and WhatsApp STOP; patient access to own data through the tracking page only; retention follows HMIS policy | existing |
| Rate limits | `pfTrack`, `pfBook`, `pfSync`, `pfDisplay`, `hmsApi` buckets | ratelimit.ts |

Pre-pilot checks: run `pnpm lint && pnpm typecheck && pnpm test`; rotate the display key and connector keys; confirm
`HMIS_DOMAINS` patient portal exposes only the allowed paths; review the audit trail after the acceptance run.
