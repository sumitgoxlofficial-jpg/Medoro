import { describe, expect, it } from "vitest";
import { DESIGN_NAV, HOME_OF, SCREENS, canOpen } from "./constants";
import { gateOf } from "./gate";

const open = (id: string) => canOpen("partner", { employee: [], hr: [], finance: [], sales: [], partner: ["employees", "attendance", "tasks", "reports", "recruitment"] }, SCREENS.find((s) => s.id === id)!);

describe("operating partner HR role is default-deny", () => {
  it("opens only the screens marked for partners", () => {
    const allowed = SCREENS.filter((s) => open(s.id)).map((s) => s.id).sort();
    expect(allowed).toEqual(["appraisal", "assignprojects", "assigntasks", "calendar", "chat", "hrappraisals", "hrattendance", "hremployees", "hrexits", "hrhome", "hrleads", "hrleave", "hrpolicies", "hrshifts", "learning", "onboarding", "orgchart", "perf", "recruit", "reports", "workforce"]);
  });
  it("never opens pay, settings, access, credentials or AI screens", () => {
    for (const id of ["payroll", "chatreview", "academy", "aihr", "settings", "saperms", "auditlogs", "credentials", "hrnewemp", "departments", "approvals", "payslips"]) expect(open(id), id).toBe(false);
  });
  it("shows a menu made only of screens it can open, and lands on the HR dashboard", () => {
    for (const [id] of DESIGN_NAV.partner) expect(open(id), id).toBe(true);
    expect(HOME_OF.partner).toBe("hrhome");
  });
  it("has no first-sign-in gate (it sets its password on the partner portal)", () => {
    expect(gateOf({ role: "partner", staffRole: "employee", mustChangePassword: true, profileDone: false, kycSubmitted: false, kycSkipped: false, docsAccepted: false, mfaSetup: true })).toBeNull();
  });
});
