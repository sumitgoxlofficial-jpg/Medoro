import { sessionToken } from "./session";
import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { gateway, sandbox, type Scope } from "./config";
import { callbackHip } from "./link-token";

const directory = z.object({
  bridge: z.object({ id: z.string().min(1), active: z.boolean(), blocklisted: z.boolean(), url: z.string().nullable() }),
  services: z.array(z.object({ id: z.string(), types: z.array(z.string()), active: z.boolean() })),
});

export async function bridge(scope: Scope, register: boolean) {
  const config = sandbox(scope);
  const origin = process.env.RENDER_EXTERNAL_URL;
  if (!config || !origin || origin !== process.env.APP_URL ||
      !/^https:\/\/medoro-abdm-sandbox(?:-[a-z0-9]+)?\.onrender\.com$/.test(origin)) return "disabled";
  const hip = callbackHip(scope);
  if (!hip) return "unconfigured";
  const call = (path: string, method: string, token?: string, body?: object) =>
    fetch(gateway + "/api/hiecm/gateway/v3/" + path, {
      method, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000),
      headers: { "REQUEST-ID": randomUUID(), TIMESTAMP: new Date().toISOString(), "X-CM-ID": "sbx",
        "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) },
      body: body && JSON.stringify(body),
    });
  const started = Date.now();
  const session = await call("sessions", "POST", undefined, { clientId: config.clientId,
    clientSecret: config.clientSecret, grantType: "client_credentials" });
  if (!session.ok) return "failed";
  const accessToken = sessionToken(await session.json(), started);
  async function inspect() {
    const result = await call("bridge-services", "GET", accessToken());
    if (result.status === 204) return "ineligible";
    if (result.status !== 200) return "failed";
    const { bridge: b, services } = directory.parse(await result.json());
    if (!b.active || b.blocklisted || !services.some(s => s.id === hip && s.active && s.types.includes("HIP"))) return "ineligible";
    if (b.url === origin || b.url === origin + "/") return "registered";
    // The URL routes every service on this bridge. Never redirect another facility.
    if (b.url || services.length !== 1 || services[0].types.some(t => t !== "HIP")) return "conflict";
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
