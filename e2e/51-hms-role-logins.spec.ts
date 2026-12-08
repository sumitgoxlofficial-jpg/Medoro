import { test, expect } from "@playwright/test";
import { anonContext, db, joinWithInvite, state, uid } from "./helpers";

/**
 * Every PIN-login HMS role: owner invites the employee through the admin UI, the employee joins, signs in with
 * Business code + Employee ID + PIN (no ?next), and must land on /hms on a dashboard dedicated to that role.
 */
const PIN = "4826";
type Spec = { role: string; title: RegExp; tiles: string[]; forbidden: string[] };
const ROLES: Spec[] = [
  { role: "Doctor", title: /Doctor workspace/, tiles: ["My appointments today", "Patients waiting", "Unsigned prescriptions"], forbidden: ["Total outstanding", "Units available"] },
  { role: "Nurse", title: /Nursing station/, tiles: ["Patients under care", "In ICU", "Unacknowledged critical alerts"], forbidden: ["Total outstanding", "Units available"] },
  { role: "Receptionist", title: /Front desk/, tiles: ["Appointments today", "Waiting in queue", "New patients registered today"], forbidden: ["Total outstanding", "Units available"] },
  { role: "Radiologist", title: /Radiology/, tiles: ["Open imaging orders", "Studies awaiting report"], forbidden: ["Total outstanding", "Units available"] },
  { role: "BloodBankOfficer", title: /Blood bank/, tiles: ["Units available", "In quarantine", "Awaiting TTI screening"], forbidden: ["Total outstanding", "Open lab orders"] },
  { role: "BillingClerk", title: /Billing counter/, tiles: ["Invoices with balance due", "Total outstanding", "Collected today"], forbidden: ["Units available", "Open lab orders"] },
  { role: "LabTechnician", title: /Laboratory bench/, tiles: ["Open lab orders", "Samples in process", "Results awaiting verification"], forbidden: ["Total outstanding", "Units available"] },
  { role: "Pathologist", title: /Pathology desk/, tiles: ["Open lab orders", "Results awaiting verification"], forbidden: ["Total outstanding", "Units available"] },
  { role: "MedicalRecordsOfficer", title: /Medical records/, tiles: ["Active patient records", "Merge requests pending"], forbidden: ["Total outstanding", "Units available"] },
  { role: "Pharmacist", title: /Hospital pharmacy/, tiles: ["Prescriptions waiting", "Dispensed today"], forbidden: ["Total outstanding", "Units available"] },
];

test.describe.serial("HMS role logins → dedicated dashboards", () => {
  for (const r of ROLES) {
    test(`${r.role}: invite → join → sign in → own dashboard`, async ({ page, browser }) => {
      const s = state();
      const contact = `${r.role.toLowerCase()}.${uid().toLowerCase()}@e2e-hospital.in`;
      const name = `E2E ${r.role}`;
      await page.goto("/hms/admin");
      await page.getByRole("button", { name: /Staff & Roles/i }).click();
      await page.getByPlaceholder("Dr. Ananya Rao").fill(name);
      await page.getByLabel("Role *").selectOption(r.role);
      await page.getByPlaceholder(/doctor@hospital.in/).fill(contact);
      await page.getByRole("button", { name: /Create Invite Code/i }).click();
      await expect(page.getByText(/Share Join Credentials/)).toBeVisible();
      const inv = await db().invite.findFirstOrThrow({ where: { contact, usedAt: null }, orderBy: { createdAt: "desc" } });

      const jctx = await anonContext(browser);
      const jp = await jctx.newPage();
      const employeeNo = await joinWithInvite(jp, { code: s.tenantCode, invite: inv.code, contact, name, pin: PIN });
      await jctx.close();

      const ctx = await anonContext(browser);
      const p = await ctx.newPage();
      // "Pharmacist" is shared with the retail product, so it follows the tenant product unless entered from the hospital entry point.
      await p.goto(r.role === "Pharmacist" ? "/signin?view=employee&next=/hms" : "/signin?view=employee");
      await p.getByLabel("Business code").fill(s.tenantCode);
      await p.getByLabel("Employee ID").fill(employeeNo);
      await p.getByLabel("4-digit PIN").fill(PIN);
      await p.getByRole("button", { name: /^Counter \d/ }).first().click();
      await p.getByRole("button", { name: "Start shift" }).click();
      await p.waitForURL((u) => !u.pathname.startsWith("/signin"), { timeout: 30_000 });

      // Landing is the hospital workspace, on the dashboard dedicated to this role.
      await expect(p).toHaveURL(/\/hms\/?$/);
      const dash = p.getByTestId("role-dashboard");
      await expect(dash).toBeVisible();
      await expect(dash).toHaveAttribute("data-role", r.role);
      await expect(dash.getByRole("heading").first()).toHaveText(r.title);
      for (const t of r.tiles) await expect(dash.getByTestId("dash-tile").filter({ hasText: t }).first()).toBeVisible();
      for (const f of r.forbidden) await expect(dash.getByText(f, { exact: true })).toHaveCount(0);
      await ctx.close();
    });
  }
});
