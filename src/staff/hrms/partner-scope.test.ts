import { describe, expect, it } from "vitest";
import { DESIGN_NAV, HOME_OF, SCREENS, canOpen } from "./constants";
import { gateOf } from "./gate";

const open = (id: string) => canOpen("partner", { employee: [], hr: [], finance: [], sales: [], partner: ["employees", "attendance", "tasks", "reports", "recruitment"] }, SCREENS.find((s) => s.id === id)!);

describe("operating partner HR role is default-deny", () => {
  it("opens only the screens marked for partners", () => {
    const allowed = SCREENS.filter((s) => open(s.id)).map((s) => s.id).sort();
    expect(allowed).toEqual(["assignprojects", "assigntasks", "calendar", "hrattendance", "hremployees", "hrhome", "hrleave", "onboarding", "hrshifts", "hrpolicies", "orgchart", "perf", "recruit", "reports"].sort());
  });
  it("never opens pay, KYC, chat, recruitment, exits, settings or access screens", () => {
    for (const id of ["payroll", "chat", "hrexits", "settings", "saperms", "auditlogs", "credentials", "hrnewemp", "departments", "workforce", "approvals"]) expect(open(id), id).toBe(false);
  });
  it("shows a menu made only of screens it can open, and lands on the HR dashboard", () => {
    for (const [id] of DESIGN_NAV.partner) expect(open(id), id).toBe(true);
    expect(HOME_OF.partner).toBe("hrhome");
  });
  it("has no first-sign-in gate (it sets its password on the partner portal)", () => {
    expect(gateOf({ role: "partner", staffRole: "employee", mustChangePassword: true, profileDone: false, kycSubmitted: false, kycSkipped: false, docsAccepted: false, mfaSetup: true })).toBeNull();
  });
});
