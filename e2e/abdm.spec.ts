import { expect, test } from "@playwright/test";

test("pharmacy privacy shows local status and sandbox is off by default", async ({ page }) => {
  await page.goto("/app/privacy");
  const panel = page.locator("section").filter({ hasText: "ABDM sandbox · Medoro Pharmacy" });
  await expect(panel).toContainText("APP-2026-17570");
  await expect(panel).toContainText("Connection disabled");
  await expect(panel).not.toContainText("APP-2026-17569");
  if (process.env.CAPTURE_ABDM === "1") await panel.screenshot({ path: "docs/abdm/pharmacy-local.png" });
  const response = await page.request.post("/api/abdm/identity", { data: { action: "send", product: "pharmacy", id: "test", consent: false } });
  expect(response.status()).toBe(400);
  expect(response.headers()["cache-control"]).toBe("no-store");
  const crossSite = await page.request.post("/api/abdm/identity", { headers: { Origin: "https://example.invalid" }, data: {} });
  expect(crossSite.status()).toBe(403);
});
