import { describe, expect, it } from "vitest";
import { addWorkingDays, gstIn, incentive, lineOf, monthEnd, payBy, prepareBy } from "./calc";

describe("operating partner incentive (agreement §9)", () => {
  it("matches the agreement's one-employee example: ₹1,18,000 collected → ₹1,00,000 eligible → ₹5,000", () => {
    const l = lineOf({ staffId: "a", name: "A", empNo: "MS-1", targetPaise: 100_000_00, collectedPaise: 118_000_00, refundPaise: 0, note: "" });
    expect(l.gstPaise).toBe(18_000_00);
    expect(l.salesPaise).toBe(100_000_00);
    const r = incentive([l], 5, 2);
    expect(r).toEqual({ eligiblePaise: 100_000_00, grossPaise: 5_000_00, tdsPaise: 100_00, netPaise: 4_900_00 });
  });
  it("matches the refund example (§9.8): ₹1,00,000 less ₹4,000 refund and ₹2,000 chargeback → ₹4,700", () => {
    const l = lineOf({ staffId: "a", name: "A", empNo: "MS-1", targetPaise: 0, collectedPaise: 118_000_00, refundPaise: 6_000_00, note: "" });
    expect(incentive([l], 5, 2).grossPaise).toBe(4_700_00);
  });
  it("pools the whole team, and a carried refund never makes the total negative", () => {
    const a = lineOf({ staffId: "a", name: "A", empNo: "1", targetPaise: 0, collectedPaise: 11_800_00, refundPaise: 0, note: "" });
    const b = lineOf({ staffId: "b", name: "B", empNo: "2", targetPaise: 0, collectedPaise: 0, refundPaise: 50_000_00, note: "" });
    expect(incentive([a, b], 5, 2).eligiblePaise).toBe(0);
    expect(incentive([a, a], 5, 2).grossPaise).toBe(1_000_00);
  });
  it("splits GST out of a GST-inclusive amount", () => expect(gstIn(1180)).toBe(180));
});

describe("working days", () => {
  it("skips weekends and holidays", () => {
    expect(addWorkingDays("2027-01-01", 1)).toBe("2027-01-04"); // Friday → Monday
    expect(addWorkingDays("2027-01-01", 1, new Set(["2027-01-04"]))).toBe("2027-01-05");
  });
  it("gives the agreement's deadlines", () => {
    expect(monthEnd("2026-12")).toBe("2026-12-31");
    expect(prepareBy("2026-12")).toBe("2027-01-11");
    expect(payBy("2027-01-07", "2027-01-06")).toBe("2027-01-21"); // the agreement's example
  });
});
