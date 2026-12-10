import { test, expect, type Page } from "@playwright/test";

/**
 * The public HMS live demo, end to end: every demo role signs in from /hospital/demo, lands on its own dashboard,
 * and every screen in that role's sidebar opens without an error page or a failed server request. Then a change is
 * attempted and refused, because demo sessions are read-only.
 */
const ROLES = [
  { key: "admin", label: "Hospital administrator", role: "MedicalSuperintendent" },
  { key: "doctor", label: "Doctor", role: "Doctor" },
  { key: "nurse", label: "Nurse", role: "Nurse" },
  { key: "reception", label: "Reception & registration", role: "Receptionist" },
  { key: "lab", label: "Laboratory", role: "LabTechnician" },
  { key: "pharmacy", label: "Hospital pharmacy", role: "Pharmacist" },
  { key: "billing", label: "Billing & cashier", role: "BillingClerk" },
] as const;

const ERROR_TEXT = /Application error|Unhandled Runtime Error|Something went wrong|This page could not be found|Internal Server Error/i;

async function signInAs(page: Page, key: string) {
  await page.goto("/hospital/demo");
  await Promise.all([
    page.waitForURL(/\/hms(\/|$)/, { timeout: 90_000 }), // the first sign-in of the day builds the demo hospital
    page.locator(`form:has(input[name="as"][value="${key}"]) button`).click(),
  ]);
}

test.describe.configure({ mode: "serial" });

for (const r of ROLES) {
  test(`demo ${r.label}: every screen in the menu opens`, async ({ browser }) => {
    test.setTimeout(240_000);
    const ctx = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const page = await ctx.newPage();
    const serverErrors: string[] = [];
    page.on("response", (res) => { if (res.status() >= 500) serverErrors.push(`${res.status()} ${res.url()}`); });

    await signInAs(page, r.key);
    await expect(page.getByText(r.role).first()).toBeVisible();
    await expect(page.locator("body")).not.toContainText(ERROR_TEXT);

    const links = [...new Set(await page.locator('aside nav a[href^="/hms"]').evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).getAttribute("href")!)))];
    expect(links.length, "role has a menu").toBeGreaterThan(1);
    for (const href of links) {
      const res = await page.goto(href, { waitUntil: "domcontentloaded" });
      expect(res?.status(), href).toBeLessThan(400);
      await expect(page.locator("main"), href).toBeVisible();
      await expect(page.locator("body"), href).not.toContainText(ERROR_TEXT);
    }
    expect(serverErrors, "no 5xx responses").toEqual([]);
    await ctx.close();
  });
}

test("demo sessions are read-only", async ({ browser }) => {
  const ctx = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await ctx.newPage();
  await signInAs(page, "reception");
  await page.goto("/hms/opd");
  await page.getByRole("button", { name: /^Call$/ }).first().click();
  await expect(page.getByText(/read-only session/i)).toBeVisible();
  await ctx.close();
});
