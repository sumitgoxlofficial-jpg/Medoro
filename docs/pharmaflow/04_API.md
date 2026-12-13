# PharmaFlow — API

Base path `/api/v1`. The machine-readable contract is served at `GET /api/v1/openapi` and kept in
[openapi.json](openapi.json). All responses are JSON `{ data }` or `{ error }` with `Cache-Control: no-store`.

## Authentication

| Caller | Mechanism | Endpoints |
| --- | --- | --- |
| Hospital staff | Medoro session cookie; mutations require a same-site `Origin` (CSRF) and are rate-limited per user | prescriptions, bookings, orders, queue, billing, admin, analytics |
| External HMIS | `x-api-key: pfk_…` (or `Authorization: Bearer`), created per connector in admin; stored hashed | `/prescriptions/sync`, `/integrations/webhooks/{fhir\|hl7\|rest}` |
| Patient | unguessable tracking id in the path (192-bit random, revocable); IP rate-limited; booking actions may require the last 4 digits of the registered mobile | `/pharmacy/tracking/{secureId}/**`, `/pharmacy/payments/verify` |
| Waiting-area TV | staff session or `?key=` display key (hashed) | `/pharmacy/display/{pharmacyId}` |

Permissions are enforced in the domain layer (`hms.pharmaflow.*`, hospital scope), not by the route.

## Idempotency

- Prescription sync: `externalId` (+ `version`) per connector → a repeat returns `duplicate: true`.
- Dispensing, payments, refunds: caller-supplied `idempotencyKey` (16–80 chars); a replay returns `replayed: true`.
- Hand-over: one open order per prescription (database constraint) regardless of how many times the event fires.
- Gateway: Razorpay payment id recorded on the invoice; the webhook and the checkout callback can both arrive.

## Endpoint map

| Method & path | Purpose |
| --- | --- |
| POST /prescriptions/sync | External prescription in (JSON / FHIR Bundle / HL7 v2) |
| GET /prescriptions · GET /prescriptions/{id} · POST /prescriptions · POST /prescriptions/{id} | List, detail (+versions), manual entry, amend/cancel |
| GET /bookings/slots · POST /bookings · PATCH /bookings/{id}/reschedule · POST /bookings/{id}/cancel | Staff booking |
| GET /pharmacy/orders · GET/DELETE /pharmacy/orders/{id} | Dashboard sections, detail, cancel |
| POST /pharmacy/orders/{id}/verify · /prepare · /ready · /invoice · /dispense | Workflow |
| POST /pharmacy/queue/issue · POST /pharmacy/queue/action · POST /pharmacy/queue/{id}/action | Walk-in token, call next/collection, token actions |
| GET /pharmacy/counters/{id} | Counter console data |
| GET /pharmacy/tracking/{secureId} · /events (SSE) · GET/POST/PATCH/DELETE /booking · POST/PUT /payment | Patient |
| POST /pharmacy/billing/invoices · GET/POST /pharmacy/payments · POST /pharmacy/payments/verify | Billing |
| GET /pharmacy/analytics | KPIs for a range |
| GET /pharmacy/display/{pharmacyId} · /events (SSE) | TV board |
| GET/POST /pharmacy/pharmacies · GET/POST /pharmacy/admin · GET /pharmacy/kiosk · GET /pharmacy/feedback | Admin, helpdesk, prescriber feedback |
| POST /integrations/webhooks/{provider} | Inbound HMIS webhooks |

## Example: external prescription

```bash
curl -X POST https://hmis.example-hospital.in/api/v1/prescriptions/sync \
  -H "x-api-key: pfk_…" -H "Content-Type: application/json" \
  -d '{"externalId":"HIS-RX-10021","patient":{"uhid":"BGH-2026-000123","fullName":"Riya Verma","phone":"98XXXXXXXX"},
       "doctor":{"registrationNo":"MMC-45678","fullName":"Dr Farah Qureshi","department":"Medicine"},
       "lines":[{"medicineName":"Metformin 500 mg","dosage":"1 tab","frequency":"1-0-1","durationDays":30,"quantity":60}]}'
```

Response `201 { "data": { "duplicate": false, "prescriptionId": "…", "orderId": "…" } }`. The patient then receives the
booking link; the order appears under *New prescriptions* on the dashboard.

## Errors

400 validation / business rule (`error` is a sentence for the user), 401 no session or bad key, 403 permission or
scope (`code` names the permission), 404 not found, 409 version conflict (stale screen), 429 rate limit (`Retry-After`),
500 unexpected (logged with correlation in server logs).
