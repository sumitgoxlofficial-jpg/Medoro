import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { setupCheck } from "./setup-check";
import { hit } from "../ratelimit";

vi.mock("../ratelimit", () => ({ hit: vi.fn() }));
const origin = "https://medoro-abdm-sandbox-test.onrender.com";
const request = vi.fn();
const service = { id: "private", types: ["HIP", "HIU"], active: true };
function directory(url: string | null, services = [service], active = true) {
  request.mockResolvedValueOnce(Response.json({ accessToken: "private", expiresIn: 90 }))
    .mockResolvedValueOnce(Response.json({ bridge: { id: "private", active, blocklisted: false, url }, services }));
}
beforeEach(() => {
  vi.stubGlobal("fetch", request);
  for (const [key, value] of Object.entries({ RENDER: "true", RENDER_EXTERNAL_URL: origin, APP_URL: origin,
    ABDM_SETUP_CHECK: "hospital:" + Date.now(), ABDM_SANDBOX_SERVICE: "true", ABDM_ENVIRONMENT: "sandbox",
    ABDM_HMS_CLIENT_ID: "synthetic", ABDM_HMS_CLIENT_SECRET: "synthetic" })) vi.stubEnv(key, value);
  vi.mocked(hit).mockResolvedValue({ ok: true, count: 1, remaining: 0, retryAfterSec: 0 });
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.resetAllMocks(); });

it.each([["ABDM_ENVIRONMENT", "production"], ["ABDM_SANDBOX_SERVICE", "false"], ["APP_URL", "https://medoro.in"],
  ["ABDM_SETUP_CHECK", "hospital:0"], ["ABDM_SETUP_CHECK", "hospital:" + (Date.now() - 1800001)],
  ["ABDM_GATEWAY_BASE_URL", "https://apis.abdm.gov.in"], ["RENDER", "false"]])("rejects unsafe %s", async (key, value) => {
  vi.stubEnv(key, value);
  expect(await setupCheck()).toBeUndefined();
  expect(request).not.toHaveBeenCalled();
});
it("never borrows HMS credentials for pharmacy", async () => {
  vi.stubEnv("ABDM_SETUP_CHECK", "pharmacy:" + Date.now()).stubEnv("ABDM_PHARMACY_CLIENT_SECRET", "");
  expect(await setupCheck()).toEqual({ product: "pharmacy", result: "missing" });
  expect(request).not.toHaveBeenCalled();
});
it("reports active roles once, without returning identifiers, tokens or names", async () => {
  directory(origin + "/", [service, { ...service, id: "other", active: false }]);
  expect(await setupCheck()).toEqual({ stage: "directory", product: "hospital", result: "active",
    callback: "matches", hipCount: 1, hiuCount: 1 });
  vi.mocked(hit).mockResolvedValueOnce({ ok: false, count: 2, remaining: 0, retryAfterSec: 60 });
  expect(await setupCheck()).toBeUndefined();
  expect(request.mock.calls.map(([, init]) => init.method)).toEqual(["POST", "GET"]);
});
it("does not retry or report a denied response body", async () => {
  request.mockResolvedValueOnce(new Response("private", { status: 401 }));
  expect(await setupCheck()).toEqual({ product: "hospital", stage: "session", status: 401, format: "text",
    requestId: request.mock.calls[0][1].headers["REQUEST-ID"] });
  expect(request).toHaveBeenCalledTimes(1);
});
it("distinguishes inactive, ambiguous, unreported and different bridges", async () => {
  directory(origin, [], false);
  expect(await setupCheck()).toMatchObject({ result: "inactive" });
  directory(origin, [service, service]);
  expect(await setupCheck()).toMatchObject({ result: "ambiguous" });
  directory(null, []);
  expect(await setupCheck()).toMatchObject({ callback: "unreported", hipCount: 0, hiuCount: 0 });
  directory(origin + ".example.com");
  expect(await setupCheck()).toMatchObject({ callback: "different" });
});
it("hides exceptions", async () => {
  request.mockRejectedValueOnce(new Error("private"));
  expect(await setupCheck()).toEqual({ product: "hospital", stage: "session", result: "unconfirmed" });
});

it("retains only a recognized provider error and the outbound correlation ID", async () => {
  request.mockResolvedValueOnce(Response.json({ accessToken: "private", expiresIn: 60 }))
    .mockResolvedValueOnce(Response.json({ error: { code: "ABDM-9999: ", message: "private" },
      requestId: "untrusted" }, { status: 500 }));
  const result = await setupCheck();
  const ids = request.mock.calls.map(([, init]) => init.headers["REQUEST-ID"]);
  expect(ids[0]).not.toBe(ids[1]);
  expect(result).toEqual({ product: "hospital", stage: "directory", status: 500, format: "json",
    requestId: ids[1], abdmError: "ABDM-9999" });
});
