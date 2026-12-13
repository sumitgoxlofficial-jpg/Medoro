/**
 * OpenAPI 3.1 description of the PharmaFlow API (served at /api/v1/openapi and copied to docs/pharmaflow/openapi.json by
 * scripts/pharmaflow-openapi.mjs). Staff endpoints use the Medoro session cookie; connector endpoints use an API key;
 * patient endpoints use the unguessable tracking id in the path.
 */
const id = { type: "string", format: "uuid" } as const;
const err = { description: "Error", content: { "application/json": { schema: { type: "object", properties: { error: { type: "string" } } } } } } as const;
const ok = (schema: object, description = "OK") => ({ description, content: { "application/json": { schema: { type: "object", properties: { data: schema } } } } });
const json = (schema: object) => ({ required: true, content: { "application/json": { schema } } });
const obj = (properties: Record<string, object>, required: string[] = []) => ({ type: "object", properties, ...(required.length ? { required } : {}) });
const str = { type: "string" } as const;
const int = { type: "integer" } as const;
const bool = { type: "boolean" } as const;
const any = { type: "object", additionalProperties: true } as const;

const line = obj({ medicineId: { ...id, nullable: true }, medicineName: str, genericName: str, strength: str, dosageForm: str, dosage: str, frequency: str, route: str, durationDays: int, quantity: int, instructions: str, refills: int }, ["medicineName", "dosage", "frequency"]);
const externalPrescription = obj({ externalId: str, version: int, pharmacyCode: str, patient: obj({ uhid: str, fullName: str, phone: str, gender: { type: "string", enum: ["male", "female", "other", "unknown"] }, dob: { type: "string", format: "date" } }, ["uhid"]), doctor: obj({ registrationNo: str, fullName: str, department: str }, ["registrationNo"]), prescribedAt: { type: "string", format: "date-time" }, notes: str, signature: str, lines: { type: "array", items: line } }, ["externalId", "patient", "doctor", "lines"]);

const staff = [{ sessionCookie: [] }];
const connector = [{ connectorApiKey: [] }];
const path = (summary: string, tags: string[], extra: object = {}) => ({ summary, tags, ...extra });
const idParam = (name: string, description: string) => ({ name, in: "path", required: true, schema: name === "secureId" ? str : id, description });
const q = (name: string, description: string, required = false, schema: object = str) => ({ name, in: "query", required, schema, description });

export const openApiSpec = {
  openapi: "3.1.0",
  info: {
    title: "MEDORO PharmaFlow API",
    version: "1.0.0",
    description: "Smart hospital pharmacy and patient flow: prescription hand-over, booking, queue, verification, preparation, billing, dispensing, tracking and analytics. One Prescription. One Connected Journey.",
  },
  servers: [{ url: "/api/v1" }],
  tags: [{ name: "Prescriptions" }, { name: "Bookings" }, { name: "Orders" }, { name: "Queue" }, { name: "Tracking (patient)" }, { name: "Billing" }, { name: "Administration" }, { name: "Analytics" }, { name: "Integrations" }],
  components: {
    securitySchemes: {
      sessionCookie: { type: "apiKey", in: "cookie", name: "medoro_session", description: "Medoro staff session (cookie). Mutations also require a same-site Origin." },
      connectorApiKey: { type: "apiKey", in: "header", name: "x-api-key", description: "HMIS connector key (pfk_…), created in PharmaFlow admin. Also accepted as Authorization: Bearer." },
    },
    schemas: { PrescriptionLine: line, ExternalPrescription: externalPrescription, Error: obj({ error: str }) },
  },
  paths: {
    "/prescriptions/sync": { post: path("Sync a finalised prescription from an external HMIS (JSON, FHIR R4 Bundle or HL7 v2). Idempotent on externalId + version.", ["Prescriptions", "Integrations"], { security: connector, requestBody: json({ oneOf: [{ $ref: "#/components/schemas/ExternalPrescription" }, { type: "object", description: "FHIR R4 Bundle (Patient, Practitioner, MedicationRequest)" }, { type: "string", description: "HL7 v2 ER7 message (text/plain)" }] }), responses: { 201: ok(obj({ duplicate: bool, prescriptionId: id, orderId: { ...id, nullable: true } })), 400: err, 401: err, 429: err } }) },
    "/prescriptions": {
      get: path("List finalised prescriptions received by a pharmacy", ["Prescriptions"], { security: staff, parameters: [q("pharmacyId", "Pharmacy", true, id), q("status", "Prescription status"), q("q", "Rx number or UHID"), q("take", "Max rows (≤200)", false, int)], responses: { 200: ok({ type: "array", items: any }), 401: err, 403: err } }),
      post: path("Authorised manual entry of a paper prescription (pharmacist)", ["Prescriptions"], { security: staff, requestBody: json(obj({ pharmacyId: id, patientId: id, doctorId: id, externalDoctorName: str, externalDoctorReg: str, notes: str, verificationNote: str, lines: { type: "array", items: line } }, ["pharmacyId", "patientId", "verificationNote", "lines"])), responses: { 201: ok(obj({ prescriptionId: id, order: any })), 400: err, 403: err } }),
    },
    "/prescriptions/{id}": {
      get: path("Prescription with versions and pharmacy orders", ["Prescriptions"], { security: staff, parameters: [idParam("id", "Prescription id")], responses: { 200: ok(any), 404: err } }),
      post: path("Prescriber amendment ({action:\"amend\"}) or cancellation ({action:\"cancel\"}); amendments create a new version", ["Prescriptions"], { security: staff, parameters: [idParam("id", "Prescription id")], requestBody: json(obj({ action: { type: "string", enum: ["amend", "cancel"] }, hospitalId: id, reason: str, notes: str, lines: { type: "array", items: line } }, ["hospitalId", "reason"])), responses: { 200: ok(any), 400: err, 403: err } }),
    },
    "/bookings": { post: path("Book a collection for an order on the patient's behalf", ["Bookings"], { security: staff, requestBody: json(obj({ orderId: id, bookingType: { type: "string", enum: ["now", "scheduled", "walk_in"] }, slotId: id, categoryId: id, source: str, note: str }, ["orderId", "bookingType"])), responses: { 201: ok(any), 400: err } }) },
    "/bookings/slots": { get: path("Collection slots for a date, or every booking option (now / today / tomorrow …) when date is omitted", ["Bookings"], { security: staff, parameters: [q("pharmacyId", "Pharmacy", true, id), q("date", "YYYY-MM-DD", false, { type: "string", format: "date" })], responses: { 200: ok(any) } }) },
    "/bookings/{id}/reschedule": { patch: path("Reschedule a booking", ["Bookings"], { security: staff, parameters: [idParam("id", "Booking id")], requestBody: json(obj({ bookingType: { type: "string", enum: ["now", "scheduled"] }, slotId: id, reason: str })), responses: { 200: ok(any), 400: err } }) },
    "/bookings/{id}/cancel": { post: path("Cancel a booking (the prescription stays open for rebooking)", ["Bookings"], { security: staff, parameters: [idParam("id", "Booking id")], requestBody: json(obj({ reason: str }, ["reason"])), responses: { 200: ok(obj({ ok: bool })), 400: err } }) },
    "/pharmacy/orders": { get: path("Dashboard: counts, queue sections, inventory alerts (filterable)", ["Orders"], { security: staff, parameters: [q("pharmacyId", "Pharmacy", true, id), q("q", "Search"), q("departmentId", "Department", false, id), q("doctorId", "Doctor", false, id), q("priority", "Priority rank", false, int), q("counterId", "Counter", false, id), q("bookingType", "now | scheduled | walk_in"), q("from", "History from (date)"), q("to", "History to (date)")], responses: { 200: ok(any) } }) },
    "/pharmacy/orders/{id}": {
      get: path("Order detail with items, stock, safety alerts, history and bill", ["Orders"], { security: staff, parameters: [idParam("id", "Order id")], responses: { 200: ok(any), 404: err } }),
      delete: path("Cancel an order", ["Orders"], { security: staff, parameters: [idParam("id", "Order id")], requestBody: json(obj({ reason: str }, ["reason"])), responses: { 200: ok(obj({ ok: bool })) } }),
    },
    "/pharmacy/orders/{id}/verify": { post: path("Pharmacist verification (verified | clarification), with item mapping, withholding and audited overrides", ["Orders"], { security: staff, parameters: [idParam("id", "Order id")], requestBody: json(obj({ decision: { type: "string", enum: ["verified", "clarification"] }, note: str, overrideNote: str, items: { type: "array", items: obj({ itemId: id, verifiedQty: int, medicineId: id, unit: { type: "string", enum: ["pack", "loose"] }, withhold: bool, substituteMedicineId: id, substitutionNote: str }) } }, ["decision"])), responses: { 200: ok(any), 400: err } }) },
    "/pharmacy/orders/{id}/prepare": { post: path("Start preparation: FEFO stock reservation", ["Orders"], { security: staff, parameters: [idParam("id", "Order id")], requestBody: json(obj({ counterId: id })), responses: { 200: ok(any), 400: err } }) },
    "/pharmacy/orders/{id}/ready": { post: path("Complete preparation and mark READY (records shortages; partial supply needs an approval note)", ["Orders"], { security: staff, parameters: [idParam("id", "Order id")], requestBody: json(obj({ items: { type: "array", items: obj({ itemId: id, preparedQty: int, shortageNote: str }, ["itemId", "preparedQty"]) }, notes: str, partialApprovalNote: str }, ["items"])), responses: { 200: ok(any), 400: err } }) },
    "/pharmacy/orders/{id}/invoice": { post: path("Raise the pharmacy bill (HospitalInvoice, billingType pharmacy)", ["Billing"], { security: staff, parameters: [idParam("id", "Order id")], requestBody: json(obj({ discountPct: { type: "number" }, overrideNote: str })), responses: { 201: ok(any), 400: err } }) },
    "/pharmacy/orders/{id}/dispense": { post: path("Dispense: the only operation that deducts stock. Idempotent on idempotencyKey.", ["Orders"], { security: staff, parameters: [idParam("id", "Order id")], requestBody: json(obj({ idempotencyKey: str, counterId: id, identityCheck: { type: "string", enum: ["token", "uhid", "phone", "id_proof", "qr"] }, identityNote: str, witnessName: str, counselingNotes: str, barcodeVerified: bool }, ["idempotencyKey", "identityCheck"])), responses: { 201: ok(obj({ replayed: bool, orderId: id, saleId: id, dispenseId: id, status: str })), 400: err, 403: err } }) },
    "/pharmacy/queue/issue": { post: path("Walk-in token for a finalised prescription", ["Queue"], { security: staff, requestBody: json(obj({ pharmacyId: id, prescriptionId: id, categoryId: id, note: str }, ["pharmacyId", "prescriptionId"])), responses: { 201: ok(any), 400: err } }) },
    "/pharmacy/queue/action": { post: path("Counter action without a token: call_next (work queue) or call_collection (ready queue)", ["Queue"], { security: staff, requestBody: json(obj({ pharmacyId: id, counterId: id, action: { type: "string", enum: ["call_next", "call_collection"] } }, ["pharmacyId", "counterId", "action"])), responses: { 200: ok(obj({ called: { nullable: true, ...obj({ tokenNo: str, orderId: id }) } })) } }) },
    "/pharmacy/queue/{id}/action": { post: path("Token action: recall, arrived, skip, requeue, cancel, reassign", ["Queue"], { security: staff, parameters: [idParam("id", "Token id")], requestBody: json(obj({ pharmacyId: id, action: { type: "string", enum: ["recall", "arrived", "skip", "requeue", "cancel", "reassign"] }, targetCounterId: id, note: str, expectedVersion: int }, ["pharmacyId", "action"])), responses: { 200: ok(obj({ ok: bool })), 400: err } }) },
    "/pharmacy/counters/{id}": { get: path("Counter console data", ["Queue"], { security: staff, parameters: [idParam("id", "Counter id")], responses: { 200: ok(any) } }) },
    "/pharmacy/tracking/{secureId}": { get: path("Patient live tracking (no PII beyond a masked name)", ["Tracking (patient)"], { parameters: [idParam("secureId", "Tracking id from the patient's link")], responses: { 200: ok(any), 400: err, 429: err } }) },
    "/pharmacy/tracking/{secureId}/events": { get: path("Server-sent change events for the order (text/event-stream)", ["Tracking (patient)"], { parameters: [idParam("secureId", "Tracking id")], responses: { 200: { description: "event-stream" }, 404: err } }) },
    "/pharmacy/tracking/{secureId}/booking": {
      get: path("Booking options for the patient (now / later today / tomorrow / other dates)", ["Tracking (patient)"], { parameters: [idParam("secureId", "Tracking id")], responses: { 200: ok(any) } }),
      post: path("Patient books", ["Tracking (patient)"], { parameters: [idParam("secureId", "Tracking id")], requestBody: json(obj({ bookingType: { type: "string", enum: ["now", "scheduled"] }, slotId: id, phoneLast4: str }, ["bookingType"])), responses: { 201: ok(any), 400: err } }),
      patch: path("Patient reschedules", ["Tracking (patient)"], { parameters: [idParam("secureId", "Tracking id")], requestBody: json(obj({ bookingId: id, bookingType: str, slotId: id, phoneLast4: str, reason: str }, ["bookingId"])), responses: { 200: ok(any), 400: err } }),
      delete: path("Patient cancels (prescription stays open)", ["Tracking (patient)"], { parameters: [idParam("secureId", "Tracking id")], requestBody: json(obj({ bookingId: id, phoneLast4: str, reason: str }, ["bookingId"])), responses: { 200: ok(obj({ ok: bool })), 400: err } }),
    },
    "/pharmacy/tracking/{secureId}/payment": {
      post: path("Create a gateway (Razorpay) order for the outstanding bill", ["Tracking (patient)", "Billing"], { parameters: [idParam("secureId", "Tracking id")], responses: { 201: ok(obj({ keyId: str, orderId: str, amountPaise: int, currency: str })), 400: err } }),
      put: path("Verify the checkout result server-side", ["Tracking (patient)", "Billing"], { parameters: [idParam("secureId", "Tracking id")], requestBody: json(obj({ orderId: str, paymentId: str, signature: str }, ["orderId", "paymentId", "signature"])), responses: { 200: ok(any), 400: err } }),
    },
    "/pharmacy/billing/invoices": { post: path("Raise the pharmacy bill for an order", ["Billing"], { security: staff, requestBody: json(obj({ orderId: id, discountPct: { type: "number" }, overrideNote: str }, ["orderId"])), responses: { 201: ok(any) } }) },
    "/pharmacy/payments": {
      get: path("Payments of a day for reconciliation", ["Billing"], { security: staff, parameters: [q("pharmacyId", "Pharmacy", true, id), q("date", "YYYY-MM-DD")], responses: { 200: ok(any) } }),
      post: path("Record a counter payment, approve hospital credit (kind credit) or refund (kind refund). Idempotent on idempotencyKey.", ["Billing"], { security: staff, requestBody: json(obj({ kind: { type: "string", enum: ["payment", "credit", "refund"] }, orderId: id, mode: { type: "string", enum: ["cash", "upi", "card", "credit"] }, amountPaise: int, referenceNo: str, note: str, reason: str, idempotencyKey: str }, ["orderId"])), responses: { 201: ok(any), 400: err } }),
    },
    "/pharmacy/payments/verify": { post: path("Verify a gateway payment for an order (patient checkout callback)", ["Billing"], { requestBody: json(obj({ trackingToken: str, orderId: str, paymentId: str, signature: str }, ["trackingToken", "orderId", "paymentId", "signature"])), responses: { 200: ok(any), 400: err } }) },
    "/pharmacy/analytics": { get: path("Operational analytics for a date range (null = no data)", ["Analytics"], { security: staff, parameters: [q("pharmacyId", "Pharmacy", true, id), q("from", "YYYY-MM-DD"), q("to", "YYYY-MM-DD")], responses: { 200: ok(any) } }) },
    "/pharmacy/display/{pharmacyId}": { get: path("Waiting-area board (tokens and counters only). Staff session or ?key=display key.", ["Queue"], { parameters: [idParam("pharmacyId", "Pharmacy id"), q("key", "Display key")], responses: { 200: ok(any), 400: err } }) },
    "/pharmacy/pharmacies": {
      get: path("Pharmacies visible to the caller", ["Administration"], { security: staff, responses: { 200: ok({ type: "array", items: any }) } }),
      post: path("Create a pharmacy branch for a hospital", ["Administration"], { security: staff, requestBody: json(obj({ hospitalId: id, branchId: id, code: str, name: str, location: str, timezone: str }, ["hospitalId", "code", "name"])), responses: { 201: ok(any) } }),
    },
    "/pharmacy/admin": {
      get: path("Pharmacy configuration (categories, counters, staff, slots, templates, connectors); ?view=health for integration health", ["Administration"], { security: staff, parameters: [q("pharmacyId", "Pharmacy", true, id), q("view", "health")], responses: { 200: ok(any) } }),
      post: path("Configuration writes dispatched on `kind`: pharmacy, category, counter, counter_status, staff, slots, slot, template, connection, connection_status, display_key, retry_event", ["Administration"], { security: staff, requestBody: json(obj({ kind: str }, ["kind"])), responses: { 200: ok(any), 400: err } }),
    },
    "/pharmacy/kiosk": { get: path("Helpdesk search: patients with open prescriptions and orders", ["Queue"], { security: staff, parameters: [q("pharmacyId", "Pharmacy", true, id), q("q", "UHID, phone or name (≥3 chars)", true)], responses: { 200: ok(any) } }) },
    "/pharmacy/feedback": { get: path("Dispensing feedback on the signed-in doctor's prescriptions", ["Prescriptions"], { security: staff, parameters: [q("hospitalId", "Hospital", true, id)], responses: { 200: ok({ type: "array", items: any }) } }) },
    "/integrations/webhooks/{provider}": { post: path("Inbound HMIS webhook by format: fhir | hl7 | rest", ["Integrations"], { security: connector, parameters: [{ name: "provider", in: "path", required: true, schema: { type: "string", enum: ["fhir", "hl7", "rest"] } }], responses: { 201: ok(any), 400: err, 401: err } }) },
    "/openapi": { get: path("This document", ["Integrations"], { responses: { 200: { description: "OpenAPI 3.1 JSON" } } }) },
  },
} as const;
