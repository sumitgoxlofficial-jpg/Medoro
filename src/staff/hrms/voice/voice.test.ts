import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { resolveSymbolicDate, spokenDay } from "./dates";
import { TOOLS, VoiceToolError, validateCall } from "./schema";
import { deriveKey, signTicket } from "./ticket";

const TODAY = "2026-12-02"; // a Wednesday

describe("symbolic dates", () => {
  it("resolves relative days", () => {
    expect(resolveSymbolicDate("today", TODAY)).toBe("2026-12-02");
    expect(resolveSymbolicDate("tomorrow", TODAY)).toBe("2026-12-03");
    expect(resolveSymbolicDate("day_after_tomorrow", TODAY)).toBe("2026-12-04");
    expect(resolveSymbolicDate("yesterday", TODAY)).toBe("2026-12-01");
  });
  it("weekday is the next one (today counts); next_ is the following calendar week; past looks back", () => {
    expect(resolveSymbolicDate("wed", TODAY)).toBe("2026-12-02");
    expect(resolveSymbolicDate("mon", TODAY)).toBe("2026-12-07");
    expect(resolveSymbolicDate("next_mon", TODAY)).toBe("2026-12-07");
    expect(resolveSymbolicDate("next_fri", TODAY)).toBe("2026-12-11");
    expect(resolveSymbolicDate("mon", TODAY, true)).toBe("2026-11-30");
    expect(resolveSymbolicDate("wed", TODAY, true)).toBe("2026-11-25");
  });
  it("explicit dates pick the sensible year and reject impossible ones", () => {
    expect(resolveSymbolicDate("d:15:12", TODAY)).toBe("2026-12-15");
    expect(resolveSymbolicDate("d:5:1", TODAY)).toBe("2027-01-05");
    expect(resolveSymbolicDate("d:28:12", "2026-01-10", true)).toBe("2025-12-28");
    expect(resolveSymbolicDate("d:31:2", TODAY)).toBeNull();
    expect(resolveSymbolicDate("whenever", TODAY)).toBeNull();
    expect(spokenDay("2026-12-02")).toMatch(/2 Dec/);
  });
});

describe("tool schema guard", () => {
  it("accepts a valid call", () => {
    expect(validateCall("get_leave_balance", { leave_type: "sick" })).toEqual({ name: "get_leave_balance", args: { leave_type: "sick" } });
    expect(validateCall("get_my_attendance", { period: "date", date: "d:3:11" }).args.date).toBe("d:3:11");
  });
  it("refuses unknown tools, unknown/identity/SQL arguments, bad enums and dates", () => {
    for (const [n, a] of [["drop_table", {}], ["get_leave_balance", { leave_type: "x" }], ["get_leave_balance", { employee_id: "e1" }], ["get_leave_balance", { sql: "select 1" }],
      ["apply_leave", { leave_type: "casual", from_day: "2026-12-05" }], ["apply_leave", { leave_type: "casual" }], ["get_my_attendance", { period: "date" }], ["__proto__", {}], ["get_leave_balance", [1]]] as const) {
      expect(() => validateCall(n, a), JSON.stringify([n, a])).toThrow(VoiceToolError);
    }
  });
  it("no tool takes an employee identity and consequential tools are marked", () => {
    for (const t of Object.values(TOOLS)) expect(Object.keys(t.params).some((k) => /employee|staff|user|sql|query/i.test(k))).toBe(false);
    expect(Object.entries(TOOLS).filter(([, t]) => t.consequential).map(([n]) => n).sort()).toEqual(["apply_leave", "cancel_leave", "raise_ticket", "request_attendance_correction"]);
  });
});

describe("session ticket", () => {
  const token = "x".repeat(32);
  it("is body.mac, signed with the derived key, short-lived, and carries no employee id", () => {
    const t = signTicket(token, { staffId: "cm123456789staff", firstName: "Asha", now: 1_700_000_000_000 });
    const [body, mac] = t.split(".");
    expect(mac).toBe(createHmac("sha256", deriveKey(token)).update(body).digest("base64url"));
    const c = JSON.parse(Buffer.from(body, "base64url").toString());
    expect(c.exp).toBe(1_700_000_060);
    expect(c.name).toBe("Asha");
    expect(JSON.stringify(c)).not.toContain("cm123456789staff");
    expect(c.nonce.length).toBeGreaterThanOrEqual(12);
    expect(signTicket(token, { staffId: "a", firstName: "A" })).not.toBe(signTicket(token, { staffId: "a", firstName: "A" }));
  });
  it("rejects a short service token", () => expect(() => signTicket("short", { staffId: "a", firstName: "A" })).toThrow());
});

describe("the profile tool (work basics about the caller)", () => {
  it("is in the schema, takes no arguments and refuses identity arguments", () => {
    expect(TOOLS.get_my_profile).toBeDefined();
    expect(TOOLS.get_my_profile.params).toEqual({});
    expect(TOOLS.get_my_profile.consequential).toBe(false);
    expect(validateCall("get_my_profile", {})).toEqual({ name: "get_my_profile", args: {} });
    expect(() => validateCall("get_my_profile", { employee_id: "e1" })).toThrow(VoiceToolError);
  });
  it("never offers salary, bank, medical, ID or contact details", () => {
    const words = TOOLS.get_my_profile.result.flatMap((f) => f.toLowerCase().split("_"));
    for (const bad of ["salary", "pay", "bank", "medical", "aadhaar", "pan", "phone", "email", "address"]) expect(words).not.toContain(bad);
    expect(TOOLS.get_my_profile.result).toEqual(expect.arrayContaining(["designation", "department", "manager_first_name", "years_with_company", "today_status", "special_day"]));
  });
});
