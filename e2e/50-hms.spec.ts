import { expect, test } from "@playwright/test";

test.describe("Medoro HMS — Landing, Auth Guards & Clinical Routes", () => {
  test("public /hospital landing page & /legal cover HMS without broken CTAs", async ({ browser }) => {
    const ctx = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const page = await ctx.newPage();

    await page.goto("/hospital");
    await expect(page).toHaveURL(/\/hospital/);
    await expect(page.getByRole("link", { name: /HMS login/i }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: /Start 7-day free trial/i }).first()).toBeVisible();

    await page.goto("/legal");
    await expect(page.getByText(/Medoro HMS/i).first()).toBeVisible();

    await page.goto("/hospital/preregistration");
    await expect(page.getByText(/Online OPD Pre-Registration/i).first()).toBeVisible();

    const preRegDir = await ctx.request.get("/api/public/hospital/preregistration");
    expect(preRegDir.status()).toBe(200);

    // Unauthenticated HMS REST APIs must enforce 401
    const unauthApi = await ctx.request.get("/api/hms/v1/org");
    expect(unauthApi.status()).toBe(401);
    const unauthTerm = await ctx.request.get("/api/hms/v1/terminology?q=fever");
    expect(unauthTerm.status()).toBe(401);
    const unauthFhir = await ctx.request.get("/api/hms/v1/fhir/r4/patient/00000000-0000-4000-8000-000000000001");
    expect(unauthFhir.status()).toBe(401);

    await ctx.close();
  });

  test("authenticated Owner loads HMS routes and bootstraps / navigates modules", async ({ page }) => {
    await page.goto("/hms");
    await expect(page).toHaveURL(/\/hms/);

    // If the owner's tenant has not bootstrapped an HMS org yet, complete org bootstrap first.
    // (Labels/button text match src/app/hms/bootstrap-view.tsx.)
    const initBtn = page.getByRole("button", { name: /Initialize HMS Organization/i });
    if (await initBtn.isVisible()) {
      await page.getByLabel(/Organization Code/i).fill("E2E-HMS");
      await page.getByLabel(/Organization Name/i).fill("Medoro E2E General Hospital");
      await page.getByLabel(/Primary Hospital Code/i).fill("HMS-MAIN");
      await page.getByLabel(/Primary Hospital Name/i).fill("Medoro E2E Main Campus");
      await initBtn.click();
      await expect(page.getByText(/Medoro E2E Main Campus/i).first()).toBeVisible({ timeout: 15_000 });
    }

    const routes = [
      "/hms",
      "/hms/admin",
      "/hms/doctors",
      "/hms/patients",
      "/hms/opd",
      "/hms/opd/display",
      "/hms/doctor-desk",
      "/hms/ipd",
      "/hms/lis",
      "/hms/clinical-ops",
      "/hms/pharmacy",
      "/hms/billing",
      "/hms/services",
      "/hms/command-centre",
      "/hms/portal/doctor",
      "/hms/portal/patient",
    ];

    for (const route of routes) {
      const res = await page.goto(route);
      expect(res?.status(), `Route ${route} returned non-2xx`).toBeLessThan(400);
      await expect(page.locator("body")).not.toContainText(/Application error|Unhandled Runtime Error/i);
    }

    // Verify Admin Staff & Roles + Audit Trail tabs render
    await page.goto("/hms/admin");
    await page.getByRole("button", { name: /Staff & Roles/i }).click();
    await expect(page.getByText(/Invite HMS Staff Member/i)).toBeVisible();
    await page.getByRole("button", { name: /Audit Trail/i }).click();
    await expect(page.getByText(/Immutable Hash-Chained Audit Events/i)).toBeVisible();

    // Verify authenticated clinical terminology API & bilingual switcher + mobile viewport
    const termRes = await page.request.get("/api/hms/v1/terminology?q=J06.9&system=ICD-10");
    expect(termRes.status()).toBe(200);

    await page.goto("/hms/services");
    await page.getByRole("button", { name: /^CSSD Autoclave \(\d+\)/ }).click();
    await expect(page.getByText(/CSSD Autoclave Sterilization Cycles/i)).toBeVisible();
    await page.getByRole("button", { name: /^Bed & Patient Enquiry \(\d+\)/ }).click();
    await expect(page.getByText(/Live Ward & Bed Vacancy Enquiry/i)).toBeVisible();

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/hospital/preregistration");
    await expect(page.getByText(/Online OPD Pre-Registration/i).first()).toBeVisible();
  });

  test("automation page fits phone & laptop viewports with zero horizontal overflow", async ({ browser }) => {
    const ctx = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const page = await ctx.newPage();

    for (const vp of [
      { width: 360, height: 740 },
      { width: 1280, height: 800 },
      { width: 1366, height: 768 },
      { width: 1536, height: 864 },
      { width: 1920, height: 1080 },
    ]) {
      await page.setViewportSize(vp);
      await page.goto("/hospital/automation");
      await expect(page.getByRole("heading", { level: 1 })).toContainText(/Everything on WhatsApp/i);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      expect(overflow, `Horizontal overflow at ${vp.width}x${vp.height}`).toBe(false);

      if (vp.width >= 1180) {
        const navCollides = await page.evaluate(() => {
          const nav = document.querySelector("header nav");
          const lang = document.querySelector('header [role="group"]');
          if (!nav || !lang) return false;
          const visibleLinks = [...nav.querySelectorAll("a")].filter((a) => getComputedStyle(a).display !== "none");
          const last = visibleLinks.at(-1);
          if (!last) return false;
          return last.getBoundingClientRect().right > lang.getBoundingClientRect().left - 4;
        });
        expect(navCollides, `Header nav overlapped language switch at ${vp.width}px`).toBe(false);
      }
    }

    await page.getByRole("button", { name: "Book Doctor Appointment" }).click();
    await expect(page.getByText(/Please select a hospital department/i)).toBeVisible();

    for (const vp of [
      { width: 360, height: 740 },
      { width: 1280, height: 800 },
    ]) {
      await page.setViewportSize(vp);
      await page.goto("/pharmaflow");
      await expect(page.getByRole("heading", { level: 1 })).toContainText(/One Connected Journey/i);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      expect(overflow, `PharmaFlow overflow at ${vp.width}x${vp.height}`).toBe(false);
    }

    await ctx.close();
  });
});
