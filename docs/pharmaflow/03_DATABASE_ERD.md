# PharmaFlow — Database ERD & migrations

Migration: `prisma/migrations/20270201000000_pharmaflow_core/migration.sql` (forward-only; existing tables only gain
nullable/defaulted columns). Apply with `pnpm prisma migrate deploy`. Rollback of the new tables is a `DROP TABLE` of the
`Pf*` tables and `PrescriptionVersion` plus dropping the added `PrescriptionOrder`/`PrescriptionLine` columns; no existing
data is rewritten, so a rollback never loses HMIS records.

```
Tenant 1─* Hospital 1─* PfPharmacy 1─* PfCounter
                           │ 1─* PfQueueCategory
                           │ 1─* PfStaffAssignment ─► User
                           │ 1─* PfCollectionSlot 1─* PfBooking
                           │ 1─* PfMessageTemplate
                           └ 1─* PfOrder ─► PrescriptionOrder (versioned) ─► Patient, DoctorProfile, ClinicalEncounter
                                  │ 1─* PfOrderItem ─► PrescriptionLine, Medicine
                                  │ 1─* PfBooking ─► PfCollectionSlot
                                  │ 1─* PfQueueToken ─► PfQueueCategory, PfCounter
                                  │ 1─* PfStockReservation ─► Batch  (Batch/StockMovement = existing ledger)
                                  │ 1─* PfPreparation
                                  │ 1─* PfOrderEvent (append-only)
                                  │ ─► HospitalInvoice (billingType pharmacy) 1─* HospitalInvoiceLine, HospitalPayment
                                  │ ─► Sale (created at dispensing by commitSale) · HospitalPharmacyDispense · ControlledMedicineLog
PrescriptionOrder 1─* PrescriptionVersion (append-only snapshots)
Hospital 1─* PfIntegrationConnection 1─* PfIntegrationEvent (unique connectionId+externalId)
HmsOutboxEvent (existing) carries pharmaflow.* events; HmsNotification (existing) carries pharmaflow_* messages
```

## Tables (new)

| Table | Purpose | Key constraints |
| --- | --- | --- |
| PfPharmacy | pharmacy branch + JSON settings | unique (hospitalId, code) |
| PfQueueCategory | configurable categories, token prefix, priority rank | unique (pharmacyId, code) |
| PfCounter | counters, served categories, assigned user, status, workload, avg service time | unique (pharmacyId, number) |
| PfStaffAssignment | operational roles per pharmacy | unique (pharmacyId, userId) |
| PfCollectionSlot | slot capacity and booked count | unique (pharmacyId, slotDate, startTime) |
| PfOrder | the pharmacy order (state machine, payment status, tracking token) | unique orderNo, unique trackingToken, partial unique open order per prescription |
| PfOrderItem | per medicine: requested / verified / prepared / dispensed, availability, substitution | index (orderId) |
| PfBooking | collection bookings, reschedule chain | unique bookingNo |
| PfQueueToken | daily tokens per category | unique (pharmacyId, categoryId, queueDate, tokenSeq) |
| PfOrderEvent | immutable history (trigger blocks UPDATE/DELETE) | index (orderId, at) |
| PfStockReservation | earmarked batch units | index (batchId, status) |
| PfPreparation | preparation sessions and shortages | |
| PfMessageTemplate | per pharmacy / event / channel / language | unique composite |
| PfIntegrationConnection | HMIS connectors, hashed API key | unique apiKeyHash |
| PfIntegrationEvent | every inbound message, status, error | unique (connectionId, externalId) |
| PrescriptionVersion | snapshot before each amendment (append-only) | unique (prescriptionId, version) |

## Columns added to existing tables

- `PrescriptionOrder`: `version`, `source` (hms/external/manual), `externalRef`, `supersededById`, `transmittedAt`,
  `pharmacyReceivedAt`, `amendedAt`, `cancelledAt`, `cancelReason`; status gains pharmacy states.
- `PrescriptionLine`: `strength`, `dosageForm`, `refills`.

## Triggers

- `medoro_notify_change` on PfOrder, PfQueueToken, PfBooking, PfCounter, PfCollectionSlot, PfOrderItem → realtime.
- `medoro_block_change` on PfOrderEvent and PrescriptionVersion → append-only.
- RLS enabled on every new table (policies generated during the staged RLS rollout).

Money is stored as BigInt paise (`unitPricePaise`, `HospitalInvoice.*Paise`). Dates that are calendar days use `DATE`.
