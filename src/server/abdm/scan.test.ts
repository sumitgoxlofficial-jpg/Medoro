import { it, expect } from "vitest";
import { planScan } from "./scan";
const now = Date.parse("2026-01-01T00:00:00Z");
const site = { tenant: "test", facility: "site" };
const incoming = { name: "Test Patient", gender: "F" as const, mobile: "9876543210", number: "12345678901234", address: "one@sbx" };
const patient = { ...site, ...incoming, name: " test  patient ", mobile: "+91 9876543210", number: "12-3456-7890-1234", patient: "p", verified: true };
const entry = { ...site, patient: "p", counter: "a", token: "7", active: true, expiresAt: new Date(now+60000).toISOString() };
const data = { ...site, incoming, counter: "a", candidates: [patient], entries: [entry] };
it("distinguishes new patients, repeat scans and other queues", () => {
  expect(planScan({ ...data, candidates: [], entries: [] }, now).action).toBe("register");
  expect(planScan(data, now)).toMatchObject({ action: "reuse", token: "7" });
  expect(planScan({ ...data, counter: "b" }, now).action).toBe("queue");
  expect(planScan(data, now+60000).action).toBe("queue");
});
it("keeps the verified beneficiary for another address and refuses ambiguous matches", () => {
  expect(planScan({ ...data, incoming: { ...incoming, address: "two@sbx" } }, now)).toMatchObject({ patient: "p", updateAddress: true });
  for (const candidates of [[patient,patient],[{ ...patient, verified: false }],[{ ...patient, name: "Different" }]])
    expect(planScan({ ...data, candidates }, now)).toEqual({ action: "review" });
});
it("rejects wrong scope, production addresses and conflicting active queues", () => {
  expect(() => planScan({ ...data, tenant: "other" }, now)).toThrow();
  expect(() => planScan({ ...data, incoming: { ...incoming, address: "test@abdm" } }, now)).toThrow();
  expect(planScan({ ...data, entries: [entry,entry] },now)).toEqual({ action: "review" });
});
