import { test, expect } from "@playwright/test";
import { anonContext, db, employeeLogin, joinWithInvite, state, uid } from "./helpers";

const ROLES = ["Doctor", "Nurse", "Receptionist", "Radiologist", "BloodBankOfficer", "BillingClerk", "LabTechnician", "Pathologist", "MedicalRecordsOfficer", "Pharmacist"] as const;
const PIN = "4826";

test.describe.serial("HMS role logins (exploration)", () => {
  for (const role of ROLES) {
    test(`${role}: invite → join → sign in → landing`, async ({ page, browser }) => {
      const s = state();
      const contact = `${role.toLowerCase()}.${uid().toLowerCase()}@e2e-hospital.in`;
      const name = `E2E ${role}`;
      await page.goto("/hms/admin");
      await page.getByRole("button", { name: /Staff & Roles/i }).click();
      await page.getByPlaceholder("Dr. Ananya Rao").fill(name);
      await page.getByLabel("Role *").selectOption(role);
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
      await employeeLogin(p, s.tenantCode, employeeNo, PIN);
      await p.waitForLoadState("networkidle");
      const links = await p.locator("nav a, aside a").allTextContents();
      console.log(`[${role}] landed ${new URL(p.url()).pathname} links:`, JSON.stringify(links.map((l) => l.trim()).filter(Boolean).slice(0, 30)));
      await ctx.close();
    });
  }
});
