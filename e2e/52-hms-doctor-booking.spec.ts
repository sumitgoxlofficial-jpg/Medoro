import { test, expect, type Browser, type Locator, type Page } from "@playwright/test";
import { anonContext, db, joinWithInvite, state, uid } from "./helpers";

/**
 * Doctor appointment booking, end to end through the UI:
 * owner sets up a doctor profile + OPD schedule + login link → receptionist registers a patient and books a slot
 * (a second booking of the same slot is not offered) → the doctor signs in and sees the appointment on their dashboard.
 */
const PIN = "4826";
const run = uid().toLowerCase();

/** selectOption by a regex over the visible option text (Playwright only matches labels exactly). */
async function pickOption(select: Locator, re: RegExp) {
  await expect.poll(async () => (await select.locator("option").allTextContents()).some((t) => re.test(t)), { timeout: 15_000 }).toBe(true);
  const texts = await select.locator("option").allTextContents();
  const values = await select.locator("option").evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value));
  await select.selectOption(values[texts.findIndex((t) => re.test(t))]);
}

/** Employees get no hospital access until an admin assigns a scope (ABAC), exactly as in a real rollout. */
async function grantHospital(owner: Page, staffLabel: string) {
  await owner.goto("/hms/admin");
  await owner.getByRole("button", { name: "User ABAC Scope" }).click();
  await owner.getByLabel("Staff User").selectOption({ label: staffLabel });
  await owner.getByLabel("Scope Level").selectOption("hospital");
  await owner.getByRole("button", { name: "Save Access Scope" }).click();
  await expect(owner.getByRole("status").filter({ hasText: /scope|access|saved|granted/i })).toBeVisible({ timeout: 15_000 });
}

async function inviteStaff(owner: Page, browser: Browser, role: string, name: string) {
  const s = state();
  const contact = `${role.toLowerCase()}.${run}@e2e-hospital.in`;
  await owner.goto("/hms/admin");
  await owner.getByRole("button", { name: /Staff & Roles/i }).click();
  await owner.getByPlaceholder("Dr. Ananya Rao").fill(name);
  await owner.getByLabel("Role *").selectOption(role);
  await owner.getByPlaceholder(/doctor@hospital.in/).fill(contact);
  await owner.getByRole("button", { name: /Create Invite Code/i }).click();
  await expect(owner.getByText(/Share Join Credentials/)).toBeVisible();
  const inv = await db().invite.findFirstOrThrow({ where: { contact, usedAt: null }, orderBy: { createdAt: "desc" } });
  const jctx = await anonContext(browser);
  const jp = await jctx.newPage();
  const employeeNo = await joinWithInvite(jp, { code: s.tenantCode, invite: inv.code, contact, name, pin: PIN });
  await jctx.close();
  return employeeNo;
}

async function signIn(browser: Browser, employeeNo: string) {
  const ctx = await anonContext(browser);
  const p = await ctx.newPage();
  await p.goto("/signin?view=employee");
  await p.getByLabel("Business code").fill(state().tenantCode);
  await p.getByLabel("Employee ID").fill(employeeNo);
  await p.getByLabel("4-digit PIN").fill(PIN);
  await p.getByRole("button", { name: /^Counter \d/ }).first().click();
  await p.getByRole("button", { name: "Start shift" }).click();
  await p.waitForURL((u) => !u.pathname.startsWith("/signin"), { timeout: 30_000 });
  return { ctx, p };
}

test.describe.serial("HMS doctor appointment booking", () => {
  let doctorEmp = "";
  let receptionEmp = "";
  const doctorName = `Booking ${run}`;
  const patientA = `Aarav${run.slice(0, 4)}`;
  const patientB = `Bhavna${run.slice(0, 4)}`;

  test("owner: create doctor profile, OPD schedule for today, link doctor login", async ({ page, browser }) => {
    doctorEmp = await inviteStaff(page, browser, "Doctor", `Dr ${doctorName}`);
    receptionEmp = await inviteStaff(page, browser, "Receptionist", "E2E Front Desk");

    await grantHospital(page, `Dr ${doctorName} (Doctor)`);
    await grantHospital(page, "E2E Front Desk (Receptionist)");

    await page.goto("/hms/doctors");
    await page.getByRole("button", { name: /Add Clinical Doctor/ }).click();
    await page.getByLabel("Full Name *").fill(doctorName);
    await page.getByLabel("Qualification *").fill("MBBS, MD");
    await page.getByLabel("Specialization *").fill("Internal Medicine");
    await page.getByLabel("Registration No. *").fill(`REG-${run}`);
    await page.getByRole("button", { name: "Create Doctor" }).click();
    const row = page.locator("tr", { hasText: doctorName });
    await expect(row).toBeVisible({ timeout: 15_000 });

    // OPD schedule for today's weekday (IST) so slots exist.
    const istDay = new Date(Date.now() + 5.5 * 3600_000).getUTCDay();
    await row.getByRole("button", { name: /Schedule/ }).click();
    await page.getByLabel("Day of Week").selectOption(String(istDay));
    await page.getByLabel("Start Time").fill("00:00");
    await page.getByLabel("End Time").fill("23:30");
    await page.getByLabel("Slot Minutes").fill("30");
    await page.getByRole("button", { name: "Save Schedule Slot" }).click();
    await expect(page.getByRole("button", { name: "Save Schedule Slot" })).toHaveCount(0, { timeout: 15_000 });

    // Link the invited Doctor login to this profile.
    await row.getByRole("button", { name: /Edit/ }).click();
    await page.getByLabel("Link Login User (Doctor Portal)").selectOption({ label: `Dr ${doctorName} (Doctor)` });
    await page.getByRole("button", { name: "Save Changes" }).click();
    await expect(page.getByRole("button", { name: "Save Changes" })).toHaveCount(0, { timeout: 15_000 });
    const profile = await db().doctorProfile.findFirstOrThrow({ where: { fullName: doctorName } });
    expect(profile.userId).not.toBeNull();
  });

  test("receptionist: register two patients and book a slot; the booked slot is no longer offered", async ({ browser }) => {
    const { ctx, p } = await signIn(browser, receptionEmp);
    await expect(p.getByTestId("role-dashboard")).toHaveAttribute("data-role", "Receptionist");

    for (const first of [patientA, patientB]) {
      await p.goto("/hms/patients");
      await p.getByRole("button", { name: /Register Patient/ }).first().click();
      await p.getByLabel("First Name *").fill(first);
      await p.getByLabel("Last Name").fill("Tester");
      await p.getByLabel("Mobile Phone").fill("9876543210");
      await p.getByRole("button", { name: /Register & Issue UHID/ }).click();
      await expect(p.getByText(first).first()).toBeVisible({ timeout: 15_000 });
    }

    await p.goto("/hms/opd");
    await p.getByRole("button", { name: /Book \/ Walk-In/ }).click();
    const book = p.getByRole("dialog");
    await pickOption(book.getByLabel("Patient *"), new RegExp(patientA));
    await pickOption(book.getByLabel("Doctor *"), new RegExp(doctorName));
    await book.getByLabel("Booking Source").selectOption("referral");
    await book.getByLabel("Chief Complaint").fill("Fever and cough");
    const slotSelect = book.getByLabel(/Time Slot/);
    await expect.poll(async () => await slotSelect.locator("option").count(), { timeout: 15_000 }).toBeGreaterThan(1);
    const slotValue = await slotSelect.locator("option").nth(1).getAttribute("value");
    expect(slotValue).toBeTruthy();
    await slotSelect.selectOption(slotValue!);
    await book.getByRole("button", { name: "Confirm Appointment" }).click();
    await expect(book).toHaveCount(0, { timeout: 15_000 });

    const appt = await db().opdAppointment.findFirstOrThrow({ where: { patient: { fullName: { contains: patientA } } }, include: { doctor: true } });
    expect(appt.doctor.fullName).toBe(doctorName);
    expect(appt.status).toBe("booked");

    // Double-booking prevention: the same slot is not offered to the next patient.
    await p.reload();
    await p.getByRole("button", { name: /Book \/ Walk-In/ }).click();
    const book2 = p.getByRole("dialog");
    await pickOption(book2.getByLabel("Patient *"), new RegExp(patientB));
    await pickOption(book2.getByLabel("Doctor *"), new RegExp(doctorName));
    await expect.poll(async () => await book2.getByLabel(/Time Slot/).locator("option").count(), { timeout: 15_000 }).toBeGreaterThan(1);
    const offered = await book2.getByLabel(/Time Slot/).locator("option").evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value));
    expect(offered).not.toContain(slotValue);

    // Check-in issues a queue token.
    await p.keyboard.press("Escape");
    await p.getByRole("button", { name: /All Appointments/ }).click();
    await p.locator("tr", { hasText: patientA }).getByRole("button", { name: /Check In/ }).click();
    await expect(p.locator("tr", { hasText: patientA })).toContainText(/checked in|waiting/i, { timeout: 15_000 });
    await ctx.close();
  });

  test("doctor: signs in and sees the booked patient on their own dashboard", async ({ browser }) => {
    const { ctx, p } = await signIn(browser, doctorEmp);
    const dash = p.getByTestId("role-dashboard");
    await expect(dash).toHaveAttribute("data-role", "Doctor");
    await expect(dash.getByRole("heading").first()).toHaveText(new RegExp(doctorName));
    await expect(dash.getByTestId("dash-tile").filter({ hasText: "My appointments today" })).toContainText("1");
    await expect(dash.getByText(new RegExp(patientA))).toBeVisible();
    await expect(dash.getByText(new RegExp(patientB))).toHaveCount(0);
    await ctx.close();
  });
});
