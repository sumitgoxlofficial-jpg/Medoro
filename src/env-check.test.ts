import { describe, expect, it } from "vitest";
import { checkEnv, previewDefaults } from "./env-check";

const base = { NODE_ENV: "production" as const, DATABASE_URL: "postgres://x", SESSION_SECRET: "s".repeat(40), HOST_KEY: "h".repeat(40), DIRECT_URL: "postgres://y", CRON_SECRET: "c".repeat(20), VERCEL: "1" };

describe("Vercel preview deployments", () => {
  it("use the preview's own address when APP_URL isn't set for previews", () => {
    const env: NodeJS.ProcessEnv = { ...base, VERCEL_ENV: "preview", VERCEL_BRANCH_URL: "medoro-git-feature-s-fafe.vercel.app", VERCEL_URL: "medoro-abc123.vercel.app" };
    expect(checkEnv(env)).toEqual([]);
    expect(env.APP_URL).toBe("https://medoro-git-feature-s-fafe.vercel.app");
  });
  it("never change production's address, or an APP_URL set for previews", () => {
    const prod: NodeJS.ProcessEnv = { ...base, VERCEL_ENV: "production", VERCEL_URL: "medoro-abc.vercel.app" };
    previewDefaults(prod);
    expect(prod.APP_URL).toBeUndefined();
    expect(checkEnv(prod)).toContain("APP_URL is not set (public address used in links and webhooks).");
    const set: NodeJS.ProcessEnv = { ...base, VERCEL_ENV: "preview", APP_URL: "https://preview.medoro.in", VERCEL_URL: "x.vercel.app" };
    previewDefaults(set);
    expect(set.APP_URL).toBe("https://preview.medoro.in");
  });
});

describe("DigiLocker", () => {
  it("is optional, but half-set it is a problem", () => {
    const ok = { ...base, APP_URL: "https://hr.test" };
    expect(checkEnv({ ...ok })).toEqual([]);
    const full = { DIGILOCKER_CLIENT_ID: "id", DIGILOCKER_CLIENT_SECRET: "secret", DIGILOCKER_BASE: "https://api.digitallocker.gov.in" };
    expect(checkEnv({ ...ok, ...full })).toEqual([]);
    expect(checkEnv({ ...ok, ...full, DIGILOCKER_BASE: undefined })).toContain("DigiLocker needs DIGILOCKER_BASE.");
    expect(checkEnv({ ...ok, DIGILOCKER_CLIENT_ID: "id" })).toContain("DigiLocker needs DIGILOCKER_CLIENT_SECRET, DIGILOCKER_BASE.");
    expect(checkEnv({ ...ok, APP_URL: undefined, VERCEL: undefined, ...full })).toContain("DigiLocker needs APP_URL (or DIGILOCKER_REDIRECT_URI), so DigiLocker knows where to send people back.");
    expect(checkEnv({ ...ok, ...full, DIGILOCKER_SCOPES: "openid email" })).toContain("DIGILOCKER_SCOPES includes unapproved or unnecessary scope(s): email.");
    expect(checkEnv({ ...ok, PAN_VERIFY_URL: "https://apisetu.gov.in/pan/v3" })).toContain("PAN_VERIFY_URL needs APISETU_APP_CLIENT_ID and APISETU_APP_CLIENT_SECRET or APISETU_API_KEY.");
  });
});

describe("Render web service", () => {
  it("checks hosted storage, cron, public address and migration credentials on Render", () => {
    const render = { ...base, VERCEL: undefined, RENDER: "true", APP_URL: "https://medoro.in" };
    expect(checkEnv(render)).toEqual([]);
    expect(checkEnv({ ...render, APP_URL: "", DIRECT_URL: "", CRON_SECRET: "", SUPABASE_URL: "https://example.org" })).toHaveLength(4);
  });
});

it("derives a sandbox address only from the HTTPS Render hostname", () => {
  const render = { ...base, VERCEL: undefined, RENDER: "true", ABDM_SANDBOX_SERVICE: "true" };
  const env: NodeJS.ProcessEnv = { ...render, RENDER_EXTERNAL_URL: "https://medoro-abdm-sandbox.onrender.com" };
  expect(checkEnv(env)).toEqual([]);
  expect(env.APP_URL).toBe(env.RENDER_EXTERNAL_URL);
  expect(checkEnv({ ...render, RENDER_EXTERNAL_URL: "https://example.invalid" })).toContain("APP_URL is not set (public address used in links and webhooks).");
});

it("rejects mixed ABDM environments and browser-exposed client settings", () => {
  const enabled = { ...base, APP_URL: "https://example.org", ABDM_ENABLED: "true",
    ABDM_SANDBOX_SERVICE: "true", ABDM_ENVIRONMENT: "sandbox" };
  expect(checkEnv(enabled)).toEqual([]);
  for (const override of [{ ABDM_SANDBOX_SERVICE: "false" }, { ABDM_ENVIRONMENT: "production" },
    { ABDM_GATEWAY_BASE_URL: "https://apis.abdm.gov.in" }, { NEXT_PUBLIC_ABDM_HMS_CLIENT_ID: "test" }])
    expect(checkEnv({ ...enabled, ...override }).some(p => p.includes("ABDM"))).toBe(true);
});
