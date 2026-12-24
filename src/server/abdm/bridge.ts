import { sessionToken } from "./session";
import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { gateway, sandbox, type Scope } from "./config";
import { callbackHip, mappedHip, readLimited } from "./link-token";

const facility = z.object({
  serviceId: z.string().min(1), bridgeId: z.string().min(1), active: z.boolean(),
  isHip: z.boolean(), isHiu: z.boolean(), isPhr: z.boolean(), isHealthLocker: z.boolean(),
});
const directory = z.object({
  bridge: z.object({ id: z.string().min(1), active: z.boolean(), blocklisted: z.boolean(), url: z.string().nullable() }),
  services: z.array(z.object({ id: z.string(), types: z.array(z.string()), active: z.boolean() })),
});

async function refusal(response: Response, requestId: string) {
  const mime = response.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  const format = mime === "application/json" ? "json" : mime === "text/html" ? "html" : mime === "text/plain" ? "text" : "other";
  const result = { status: response.status, requestId, format };
  if (format !== "json") return result;
  const body = await readLimited(response).catch(() => null);
  const match = (value: unknown) => typeof value === "string" && /^(ABDM-[0-9]{4})(?:: *)?$/.exec(value);
  const code = match(body?.error?.code) || match(body?.code);
  return code ? { ...result, abdmError: code[1] } : result;
}

async function openDirectory(config: { clientId: string; clientSecret: string }) {
  const call = (path: string, method: string, token?: string, body?: object, requestId = randomUUID()) =>
    fetch(gateway + "/api/hiecm/gateway/v3/" + path, {
      method, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000),
      headers: { "REQUEST-ID": requestId, TIMESTAMP: new Date().toISOString(), "X-CM-ID": "sbx",
        "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) },
      body: body && JSON.stringify(body),
    });
  const requestId = randomUUID();
  const started = Date.now();
  const session = await call("sessions", "POST", undefined, { clientId: config.clientId,
    clientSecret: config.clientSecret, grantType: "client_credentials" }, requestId);
  if (!session.ok) return { refusal: await refusal(session, requestId) };
  const accessToken = sessionToken(await session.json(), started);
  return { call, accessToken };
}

export async function bridge(scope: Scope, register: boolean) {
  const config = sandbox(scope);
  const origin = process.env.RENDER_EXTERNAL_URL;
  if (!config || !origin || origin !== process.env.APP_URL ||
      !/^https:\/\/medoro-abdm-sandbox(?:-[a-z0-9]+)?\.onrender\.com$/.test(origin)) return "disabled";
  const hip = mappedHip(scope);
  if (!hip || hip === "." || hip === ".." || (register && callbackHip(scope) !== hip)) return "unconfigured";
  const servicePath = "bridge-service/serviceId/" + encodeURIComponent(hip);
  const login = await openDirectory(config);
  if (!("accessToken" in login) || !login.accessToken)
    return login.refusal?.status === 403 && login.refusal.format === "html" ? "blocked" : "failed";
  const { accessToken, call } = login;
  async function inspect() {
    const result = await call("bridge-services", "GET", accessToken());
    if (result.status === 204) return "ineligible";
    if (result.status !== 200) return "failed";
    const { bridge: b, services } = directory.parse(await result.json());
    if (!b.active || b.blocklisted || !services.some(s => s.id === hip && s.active && s.types.includes("HIP"))) return "ineligible";
    const detail = await call(servicePath, "GET", accessToken());
    if (detail.status === 204) return "ineligible";
    if (detail.status !== 200) return "failed";
    const service = facility.parse(await detail.json());
    if (!service.active || !service.isHip || service.serviceId !== hip || service.bridgeId !== b.id ||
        services.filter(s => s.id === hip).length !== 1) return "ineligible";
    if (b.url === origin || b.url === origin + "/") return "registered";
    // The URL routes every service on this bridge. Never redirect another facility.
    if (service.isHiu || service.isPhr || service.isHealthLocker || b.url || services.length !== 1 || services[0].types.some(t => t !== "HIP")) return "conflict";
    return "empty";
  }
  const state = await inspect();
  if (!register || state !== "empty") return state;
  // Confirm the deployed receiver rejects anonymous callbacks with the expected challenge.
  const probe = await fetch(origin + "/api/v3/hip/token/on-generate-token", {
    method: "POST", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(10000),
    headers: { "Content-Type": "application/json" }, body: "{}",
  });
  if (probe.status !== 401) return "unconfigured";
  const current = await inspect();
  if (current !== "empty") return current;
  const update = await call("bridge/url", "PATCH", accessToken(), { url: origin });
  if (update.status !== 202) return "failed";
  return await inspect() === "registered" ? "registered" : "unconfirmed";
}

// Operator-only diagnostics. No patient scope, callback mutation or facility auto-selection.
export async function directorySummary(config: { clientId: string; clientSecret: string }, origin: string) {
  let stage = "session";
  try {
    const login = await openDirectory(config);
    if (!login.accessToken) return { stage, ...login.refusal };
    stage = "directory";
    const requestId = randomUUID();
    const response = await login.call("bridge-services", "GET", login.accessToken(), undefined, requestId);
    if (response.status !== 200) return { stage, ...await refusal(response, requestId) };
    const { bridge, services } = directory.parse(await response.json());
    if (!bridge.active || bridge.blocklisted) return { stage, result: "inactive" };
    if (new Set(services.map(s => s.id)).size !== services.length || services.some(s => !s.id.trim()))
      return { stage, result: "ambiguous" };
    const count = (role: string) => services.filter(s => s.active && s.types.includes(role)).length;
    return { stage, result: "active", hipCount: count("HIP"), hiuCount: count("HIU"),
      callback: !bridge.url ? "unreported" : [origin, origin + "/"].includes(bridge.url) ? "matches" : "different" };
  } catch {
    return { stage, result: "unconfirmed" };
  }
}
