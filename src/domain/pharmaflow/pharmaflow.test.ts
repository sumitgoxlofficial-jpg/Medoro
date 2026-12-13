import { describe, expect, it } from "vitest";
import { includedTax, invoiceLinesFor } from "./billing";
import { externalPrescriptionSchema, patientBookingSchema, queueActionSchema } from "./contracts";
import { fhirBundleToPrescription, hl7ToPrescription } from "./fhir";
import { DEFAULT_TEMPLATES, PF_NOTIFICATION_EVENTS, renderTemplate } from "./notify";
import { tokenLabel } from "./queue";
import { hoursFor, localMinutes, nowBookingOpen, parseSettings, slotTimesFor, zonedInstant } from "./settings";
import { assertTokenTransition, assertTransition, canTransition, dispensingAllowedByPayment, ORDER_STATUSES, ORDER_TRANSITIONS, PATIENT_STATUS_TEXT } from "./state";
import { classifyAvailability } from "./stock";

describe("PharmaFlow order state machine", () => {
  it("allows only the documented transitions", () => {
    expect(canTransition("received", "queued")).toBe(true);
    expect(canTransition("received", "ready")).toBe(false);
    expect(canTransition("queued", "dispensed")).toBe(false);
    expect(canTransition("ready", "dispensed")).toBe(true);
    expect(canTransition("dispensed", "ready")).toBe(false);
    expect(canTransition("cancelled", "queued")).toBe(false);
    expect(() => assertTransition("verified", "dispensed")).toThrow(/cannot move/);
    expect(() => assertTokenTransition("served", "called")).toThrow();
  });
  it("covers every status with a transition table and patient wording", () => {
    for (const s of ORDER_STATUSES) {
      expect(ORDER_TRANSITIONS[s]).toBeDefined();
      expect(PATIENT_STATUS_TEXT[s].length).toBeGreaterThan(5);
    }
  });
  it("gates dispensing on the payment policy", () => {
    expect(dispensingAllowedByPayment("pay_before_dispense", "invoiced").ok).toBe(false);
    expect(dispensingAllowedByPayment("pay_before_dispense", "paid").ok).toBe(true);
    expect(dispensingAllowedByPayment("pay_before_dispense", "credit_approved").ok).toBe(true);
    expect(dispensingAllowedByPayment("pay_at_counter", "unbilled").ok).toBe(true);
    expect(dispensingAllowedByPayment("credit_allowed", "unbilled").ok).toBe(true);
  });
});

describe("PharmaFlow settings & slots", () => {
  it("fills defaults and computes slots from operating hours", () => {
    const s = parseSettings({ booking: { slotMinutes: 60 } });
    expect(s.booking.slotMinutes).toBe(60);
    expect(s.booking.maxPerSlot).toBe(10);
    expect(s.payment.policy).toBe("pay_before_dispense");
    const monday = "2026-12-14";
    expect(hoursFor(s, monday)).toEqual({ open: "08:00", close: "20:00" });
    expect(slotTimesFor(s, monday)).toHaveLength(12);
    expect(slotTimesFor(s, monday)[0]).toEqual({ startTime: "08:00", endTime: "09:00" });
    expect(slotTimesFor(parseSettings({ holidays: [monday] }), monday)).toEqual([]);
  });
  it("turns a pharmacy-local slot time into the right instant in any zone", () => {
    expect(zonedInstant("2026-12-14", "10:00", "Asia/Kolkata").toISOString()).toBe("2026-12-14T04:30:00.000Z");
    expect(zonedInstant("2026-12-14", "00:30", "Asia/Kolkata").toISOString()).toBe("2026-12-13T19:00:00.000Z");
    expect(zonedInstant("2026-07-01", "09:00", "Europe/London").toISOString()).toBe("2026-07-01T08:00:00.000Z");
    expect(zonedInstant("2026-12-14", "09:00", "UTC").toISOString()).toBe("2026-12-14T09:00:00.000Z");
  });
  it("opens and closes 'collect now' by local time with the closing cut-off", () => {
    const s = parseSettings({});
    // 10:00 IST on a Monday
    const open = new Date("2026-12-14T04:30:00.000Z");
    expect(localMinutes(open, "Asia/Kolkata")).toEqual({ dateIso: "2026-12-14", minutes: 600 });
    expect(nowBookingOpen(s, open, "Asia/Kolkata").open).toBe(true);
    // 19:45 IST: within the 30-minute cut-off before the 20:00 close
    expect(nowBookingOpen(s, new Date("2026-12-14T14:15:00.000Z"), "Asia/Kolkata").open).toBe(false);
    // 06:00 IST: before opening
    expect(nowBookingOpen(s, new Date("2026-12-14T00:30:00.000Z"), "Asia/Kolkata").reason).toMatch(/opens at/);
    expect(nowBookingOpen(parseSettings({ booking: { allowNow: false } }), open, "Asia/Kolkata").open).toBe(false);
  });
});

describe("PharmaFlow tokens, availability and billing maths", () => {
  it("formats tokens per category prefix", () => {
    expect(tokenLabel("G", 1)).toBe("G-001");
    expect(tokenLabel("P", 42)).toBe("P-042");
  });
  it("classifies availability from free stock", () => {
    expect(classifyAvailability(10, 10)).toBe("available");
    expect(classifyAvailability(3, 10)).toBe("partial");
    expect(classifyAvailability(0, 10)).toBe("unavailable");
    expect(classifyAvailability(0, 0)).toBe("available");
  });
  it("computes GST included in MRP and builds bill lines from prepared quantities", () => {
    expect(includedTax(11200n, 12)).toBe(1200n);
    expect(includedTax(10500n, 5)).toBe(500n);
    expect(includedTax(1000n, 0)).toBe(0n);
    const lines = invoiceLinesFor([
      { id: "a", medicineName: "Paracetamol", strength: "650 mg", unit: "pack", requestedQty: 2, verifiedQty: 2, preparedQty: 1, dispensedQty: 0, status: "short", unitPricePaise: 3000n, gstRate: 12 },
      { id: "b", medicineName: "Withheld", strength: null, unit: "pack", requestedQty: 1, verifiedQty: 0, preparedQty: 0, dispensedQty: 0, status: "withheld", unitPricePaise: 1000n, gstRate: 12 },
    ], "ready");
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ qty: 1, totalPaise: 3000n, gstRate: 12 });
    expect(() => invoiceLinesFor([{ id: "c", medicineName: "Unmapped", strength: null, unit: "pack", requestedQty: 1, verifiedQty: 1, preparedQty: 0, dispensedQty: 0, status: "verified", unitPricePaise: null, gstRate: null }], "verified")).toThrow(/no price/);
  });
});

describe("PharmaFlow notifications", () => {
  it("has a default template in every language for every event", () => {
    for (const lang of Object.keys(DEFAULT_TEMPLATES)) for (const ev of PF_NOTIFICATION_EVENTS) expect(DEFAULT_TEMPLATES[lang][ev]).toBeTruthy();
  });
  it("renders placeholders and drops missing ones", () => {
    expect(renderTemplate("{hospital}: token {token} at {counter}.", { hospital: "City", token: "G-001" })).toBe("City: token G-001 at .");
  });
});

describe("PharmaFlow contracts and connectors", () => {
  it("validates the external prescription shape", () => {
    expect(() => externalPrescriptionSchema.parse({ externalId: "x", patient: { uhid: "U1" }, doctor: { registrationNo: "R1" }, lines: [] })).toThrow();
    const ok = externalPrescriptionSchema.parse({ externalId: "x", patient: { uhid: "U1" }, doctor: { registrationNo: "R1" }, lines: [{ medicineName: "Metformin 500", dosage: "1 tab", frequency: "1-0-1" }] });
    expect(ok.lines[0].route).toBe("oral");
    expect(ok.version).toBe(1);
    expect(() => patientBookingSchema.parse({ bookingType: "scheduled", phoneLast4: "12a4" })).toThrow();
    expect(() => queueActionSchema.parse({ pharmacyId: "not-a-uuid", action: "call_next" })).toThrow();
  });
  it("reads a FHIR R4 bundle", () => {
    const rx = fhirBundleToPrescription({
      resourceType: "Bundle", id: "b1", entry: [
        { resource: { resourceType: "Patient", id: "p1", identifier: [{ system: "urn:uhid", value: "BGH-2026-000001" }], name: [{ given: ["Aarav"], family: "Sharma" }], gender: "male", birthDate: "1990-05-14", telecom: [{ system: "phone", value: "9876543210" }] } },
        { resource: { resourceType: "Practitioner", id: "d1", identifier: [{ system: "urn:nmc", value: "NMC-1001" }], name: [{ text: "Dr Nisha Kulkarni" }] } },
        { resource: { resourceType: "MedicationRequest", id: "mr1", authoredOn: "2026-12-13T10:00:00Z", medicationCodeableConcept: { text: "Metformin 500 mg" }, dosageInstruction: [{ text: "1 tablet twice daily", timing: { code: { text: "BD" } }, doseAndRate: [{ doseQuantity: { value: 1, unit: "tab" } }] }], dispenseRequest: { quantity: { value: 60 }, expectedSupplyDuration: { value: 30, unit: "d" }, numberOfRepeatsAllowed: 2 } } },
      ],
    });
    expect(rx.externalId).toBe("b1");
    expect(rx.patient).toMatchObject({ uhid: "BGH-2026-000001", fullName: "Aarav Sharma", phone: "9876543210", gender: "male", dob: "1990-05-14" });
    expect(rx.doctor).toMatchObject({ registrationNo: "NMC-1001", fullName: "Dr Nisha Kulkarni" });
    expect(rx.lines[0]).toMatchObject({ medicineName: "Metformin 500 mg", dosage: "1 tab", frequency: "BD", quantity: 60, durationDays: 30, refills: 2 });
    expect(() => fhirBundleToPrescription({ resourceType: "Bundle", entry: [] })).toThrow(/no Patient/);
  });
  it("reads an HL7 v2 RDE message", () => {
    const msg = ["MSH|^~\\&|HIS|HOSP|PHARMAFLOW|MEDORO|20261213100000||RDE^O11|MSG0001|P|2.5", "PID|1||BGH-2026-000002^^^HOSP^MR||Verma^Riya||19880201|F|||||9811111111", "ORC|NW|ORD1||||||||||NMC-2002^Qureshi^Farah", "RXE|1|MET500^Metformin 500 mg|1||TAB|||||60||2", "TQ1|1||BID^Twice daily|||30 d"].join("\r");
    const rx = hl7ToPrescription(msg);
    expect(rx.externalId).toBe("MSG0001");
    expect(rx.patient).toMatchObject({ uhid: "BGH-2026-000002", fullName: "Riya Verma", gender: "female", dob: "1988-02-01", phone: "9811111111" });
    expect(rx.doctor).toMatchObject({ registrationNo: "NMC-2002", fullName: "Farah Qureshi" });
    expect(rx.lines[0]).toMatchObject({ medicineName: "Metformin 500 mg", quantity: 60, frequency: "Twice daily", durationDays: 30, refills: 2 });
    expect(() => hl7ToPrescription("MSH|^~\\&|A|B|C|D|1||ADT^A01|1|P|2.5")).toThrow(/PID/);
  });
});
