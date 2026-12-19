import "server-only";
import { hkdfSync } from "node:crypto";
import { decideFlow, parseDataFlowConfig } from "@/domain/hms/platform/data-flow";

export const products = {
  hospital: { name: "Medoro HMS", application: "APP-2026-17569", prefix: "HMS" },
  pharmacy: { name: "Medoro Pharmacy", application: "APP-2026-17570", prefix: "PHARMACY" },
};
export type Product = keyof typeof products;
export type Scope = { tenantId: string; facilityId: string; product: Product };
export const gateway = "https://dev.abdm.gov.in";
export const abha = "https://abhasbx.abdm.gov.in";

export function configuration(product: Product, env: Record<string, string | undefined> = process.env) {
  const prefix = "ABDM_" + products[product].prefix;
  const clientId = env[prefix + "_CLIENT_ID"]?.trim();
  const clientSecret = env[prefix + "_CLIENT_SECRET"]?.trim();
  const credentials = !!clientId && !!clientSecret;
  const seed = env.ABDM_SANDBOX_SEED;
  // Render generates opaque random strings. Keep the original explicit key format
  // for existing deployments and reject ambiguous configurations.
  const isolated = env.ABDM_SANDBOX_SERVICE === "true";
  const key = isolated && seed
    ? !env.ABDM_SANDBOX_KEY && seed.length >= 32 && seed !== env.HOST_KEY && seed !== env.SESSION_SECRET
      ? Buffer.from(hkdfSync("sha256", seed, "medoro-abdm", "sandbox-v1", 32)).toString("hex")
      : undefined
    : env.ABDM_SANDBOX_KEY;
  let approved = product === "pharmacy";
  if (product === "hospital") {
    try {
      const decision = decideFlow(parseDataFlowConfig(env.HMIS_DATA_FLOWS), "abdm.exchange");
      approved = decision.allowed && decision.destination === abha;
    } catch { approved = false; }
  }
  const render = env.RENDER === "true" || !!env.RENDER_SERVICE_ID;
  const allowedService = !render || (isolated && !!env.APP_URL && env.APP_URL === env.RENDER_EXTERNAL_URL
    && /^https:\/\/medoro-abdm-sandbox(?:-[a-z0-9]+)?\.onrender\.com$/.test(env.APP_URL));
  const enabled = approved && allowedService && env.ABDM_ENABLED === "true" && env.ABDM_ENVIRONMENT === "sandbox"
    && (env.ABDM_GATEWAY_BASE_URL || gateway) === gateway && (env.ABDM_ABHA_BASE_URL || abha) === abha
    && !!key && /^[a-f0-9]{64}$/i.test(key);
  return { approved, credentials, enabled: enabled && credentials, clientId, clientSecret, key };
}

export function sandbox(scope: Scope) {
  const config = configuration(scope.product);
  const allowed = process.env.ABDM_SANDBOX_FACILITIES?.split(",").map(s => s.trim());
  if (!config.enabled || !allowed?.includes([scope.product, scope.tenantId, scope.facilityId].join(":"))) return null;
  return { clientId: config.clientId!, clientSecret: config.clientSecret!, key: Buffer.from(config.key!, "hex") };
}
