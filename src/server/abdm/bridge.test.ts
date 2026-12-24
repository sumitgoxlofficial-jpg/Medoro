import { afterEach, expect, it, vi } from "vitest";
import { bridge } from "./bridge";
vi.mock("./link-token", () => ({ mappedHip: () => "test-hip", callbackHip: () => process.env.ABDM_LINK_CALLBACK_ENABLED === "false" ? null : "test-hip" }));
vi.mock("./config", () => ({ sandbox: () => ({ clientId: "id", clientSecret: "secret" }), gateway: "https://dev.abdm.gov.in" }));
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

const origin = "https://medoro-abdm-sandbox-7z2v.onrender.com";
const scope = { product: "pharmacy", tenantId: "test", facilityId: "demo" } as const;
function setup(url = "", probe = 401, shared = false, persist = true, changes: object = {}) {
  vi.stubEnv("APP_URL", origin).stubEnv("RENDER_EXTERNAL_URL", origin);
  const service = { id: "test-hip", types: ["HIP"], active: true };
  const patches: string[] = [];
  vi.stubGlobal("fetch", async (target: string, init: RequestInit) => {
    const headers = new Headers(init.headers);
    if (target === origin + "/api/v3/hip/token/on-generate-token") {
      expect(headers.has("authorization")).toBe(false);
      return new Response(null, { status: probe });
    }
    expect(target.startsWith("https://dev.abdm.gov.in/api/hiecm/gateway/v3/")).toBe(true);
    if (target.endsWith("/sessions")) return Response.json({ expiresIn: 60, accessToken: "token" });
    expect(headers.get("authorization")).toBe("Bearer token");
    if (target.endsWith("/bridge-services")) return Response.json({
      bridge: { id: "test", active: true, blocklisted: false, url },
      services: shared ? [service, { ...service, id: "other" }] : [service],
    });
    if (target.endsWith("/bridge-service/serviceId/test-hip")) {
      expect(init.method).toBe("GET");
      expect(headers.get("x-cm-id")).toBe("sbx");
      return Response.json({ serviceId: service.id, bridgeId: "test", active: true, isHip: true,
        isHiu: false, isPhr: false, isHealthLocker: false, ...changes });
    }
    expect(target.endsWith("/bridge/url")).toBe(true);
    expect(init.method).toBe("PATCH");
    patches.push(String(init.body));
    if (persist) url = JSON.parse(String(init.body)).url;
    return new Response(null, { status: 202 });
  });
  return patches;
}

it("only registers the pinned callback once and confirms it by reading back", async () => {
  const patches = setup();
  expect(await bridge(scope, false)).toBe("empty");
  expect(patches).toHaveLength(0);
  expect(await bridge(scope, true)).toBe("registered");
  expect(await bridge(scope, true)).toBe("registered");
  expect(patches).toEqual([JSON.stringify({ url: origin })]);
});
it.each([["https://existing.test", 401, false, "conflict"], ["", 401, true, "conflict"],
  ["", 503, false, "unconfigured"], ["", 200, false, "unconfigured"]] as const)(
  "leaves URL %s alone for probe %s shared %s", async (url, probe, shared, state) => {
    const patches = setup(url, probe, shared);
    expect(await bridge(scope, true)).toBe(state);
    expect(patches).toHaveLength(0);
  });
it("does not treat acceptance as confirmation", async () => {
  setup("", 401, false, false);
  expect(await bridge(scope, true)).toBe("unconfirmed");
});

it.each([{ bridgeId: "other" }, { serviceId: "other" }, { active: false }, { isHip: false }])(
  "rejects a contradictory registry result %j", async changes => {
    const patches = setup("", 401, false, true, changes);
    expect(await bridge(scope, true)).toBe("ineligible");
    expect(patches).toHaveLength(0);
  });

it.each([{ isHiu: true }, { isPhr: true }, { isHealthLocker: true }])(
  "protects shared services %j from callback changes", async changes => {
    const patches = setup("", 401, false, true, changes);
    expect(await bridge(scope, true)).toBe("conflict");
    expect(patches).toHaveLength(0);
  });

it("permits inspection before signing setup without allowing registration", async () => {
  const patches = setup();
  vi.stubEnv("ABDM_LINK_CALLBACK_ENABLED", "false");
  expect(await bridge(scope, false)).toBe("empty");
  expect(await bridge(scope, true)).toBe("unconfigured");
  expect(patches).toHaveLength(0);
});

it("names a firewall refusal at login and changes nothing", async () => {
  vi.stubEnv("APP_URL", origin).stubEnv("RENDER_EXTERNAL_URL", origin);
  const request = vi.fn(async () => new Response("<h1>403 ERROR</h1>", { status: 403, headers: { "Content-Type": "text/html" } }));
  vi.stubGlobal("fetch", request);
  expect(await bridge(scope, true)).toBe("blocked");
  expect(request).toHaveBeenCalledTimes(1);
});
