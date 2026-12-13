# PharmaFlow — Event architecture

## Transactional outbox

Every business transaction that must have a side effect outside the database (notify the patient, hand a prescription
over, tell an external system) writes an `HmsOutboxEvent` row in the same transaction (`publishPfEvent`,
`queuePfNotification`). Nothing is sent from inside the transaction, so a rollback can never produce a message, and a
commit can never lose one. The shared minute scheduler (`src/server/cron.ts` → `hmsOutboxTick`) delivers pending events
with exponential backoff (15 s → 30 min, 5 attempts, then `failed` and visible in *Integration health* for manual retry).

| Event | Published when | Consumer |
| --- | --- | --- |
| PRESCRIPTION_FINALIZED | Doctor signs / connector imports / pharmacist enters a prescription | `receivePrescription` (creates the order, idempotent). The same call also runs immediately after commit for speed; the outbox is the safety net |
| PRESCRIPTION_TRANSMITTED / RECEIVED / UPDATED | hand-over, amendment | history, analytics, future outbound webhooks |
| BOOKING_CREATED / RESCHEDULED / CANCELLED, SLOT_RESERVED | booking engine | — |
| QUEUE_TOKEN_ISSUED | token issue | — |
| PHARMACY_VERIFIED, CLARIFICATION_REQUESTED | verification | prescriber feedback |
| PREPARATION_STARTED, MEDICINE_RESERVED, ORDER_READY | preparation | — |
| PAYMENT_COMPLETED | bill fully paid | — |
| PATIENT_ARRIVED, DISPENSING_COMPLETED, INVENTORY_UPDATED | counter / dispensing | — |
| ORDER_CANCELLED, ORDER_NO_SHOW, ORDER_DELAYED | staff, patient, scheduler | — |
| NOTIFICATION_SENT / FAILED | recorded as `HmsNotification.status` + order history | — |
| pharmaflow.notification.dispatch | a notification was queued | `dispatchPfNotification` (WhatsApp template → text → SMS fallback) |

Realtime UI updates are a separate, data-free channel: Postgres triggers emit `pg_notify('medoro_change')` on commit and
servers fan it out as server-sent events.

## Background jobs (`pharmaFlowTick`, every minute; `daily` flag once a day)

| Job | What it does | Idempotency |
| --- | --- | --- |
| promoteScheduledOrders | booked → queued when the slot is within `prepLeadMinutes` | order lock + status check |
| sendReminders | WhatsApp/SMS reminder `reminderMinutesBefore` the slot | `reminderSentAt` |
| detectNoShows | ready orders past `noShowGraceMinutes` → no_show, reservations released, patient told | status check |
| detectDelays | open orders past promised time + threshold → one alert, patient told | `delayAlertedAt` |
| expireStale | unbooked orders past `bookingLinkHours` → expired; stale reservations released | status check |
| reconcileDispensing | finishes orders whose sale committed but follow-up did not | sale idempotency key |
| sweepUnreceived | prescriptions marked sent that never produced an order | open-order constraint |
| ensureSlots (daily) | creates slots for the horizon; prunes old empty slots | `skipDuplicates` |

Every job runs per pharmacy inside a try/catch, so one failure never stops the others, and every job is safe to run
twice. Scheduler health is recorded by the existing `SystemHeartbeat`.
