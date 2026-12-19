import "server-only";
import { configuration, products, sandbox, type Scope } from "./config";
import { callbackHip } from "./link-token";

export function readiness(scope: Scope) {
  const config = configuration(scope.product);
  const prefix = "ABDM_" + products[scope.product].prefix;
  const selector = [scope.product, scope.tenantId, scope.facilityId].join(":");
  const identity: string[] = [];
  if (!config.clientId) identity.push(prefix + "_CLIENT_ID");
  if (!config.clientSecret) identity.push(prefix + "_CLIENT_SECRET");
  if (!config.approved) identity.push("HMIS_DATA_FLOWS approval for abdm.exchange");
  if (!process.env.ABDM_SANDBOX_FACILITIES?.split(",").some(s => s.trim() === selector))
    identity.push("ABDM_SANDBOX_FACILITIES");
  if (process.env.ABDM_ENABLED !== "true") identity.push("ABDM_ENABLED");
  if (!identity.length && !sandbox(scope)) identity.push("Check sandbox origin, environment and key");
  const callback = ["ABDM_CALLBACK_PUBLIC_KEY", "ABDM_CALLBACK_ISSUER", "ABDM_CALLBACK_SUBJECT",
    "ABDM_CALLBACK_AUDIENCE", "ABDM_HIP_MAP"].filter(k => !process.env[k]?.trim());
  if (process.env.ABDM_LINK_CALLBACK_ENABLED !== "true") callback.push("ABDM_LINK_CALLBACK_ENABLED");
  if (!identity.length && !callback.length) {
    try {
      if (!callbackHip(scope)) callback.push("Check signing key and facility HIP mapping");
    } catch { callback.push("Check signing key and facility HIP mapping"); }
  }
  return { identity, callback };
}
