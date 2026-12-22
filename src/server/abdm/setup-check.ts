import "server-only";
import { hit } from "../ratelimit";
import { directorySummary } from "./bridge";
import { configuration, gateway } from "./config";

export async function setupCheck() {
  const env = process.env;
  const origin = env.RENDER_EXTERNAL_URL;
  const [product, issued, ...extra] = (env.ABDM_SETUP_CHECK ?? "").split(":");
  const age = Date.now() - Number(issued);
  if ((product !== "hospital" && product !== "pharmacy") || extra.length ||
      !/^\d{13}$/.test(issued) || age < 0 || age >= 1800000 ||
      env.RENDER !== "true" || env.ABDM_SANDBOX_SERVICE !== "true" ||
      env.ABDM_ENVIRONMENT !== "sandbox" || (env.ABDM_GATEWAY_BASE_URL || gateway) !== gateway ||
      !origin || origin !== env.APP_URL ||
      !/^https:\/\/medoro-abdm-sandbox(?:-[a-z0-9]+)?\.onrender\.com$/.test(origin)) return;
  const { clientId, clientSecret } = configuration(product);
  if (!clientId || !clientSecret) return { product, result: "missing" };
  // Anchor the atomic rate-limit window to the request, including across UTC midnight.
  const claim = await hit({ name: "abdmSetup", limit: 1, windowSec: 3600, what: "setup checks" },
    product + ":" + issued, new Date(Number(issued)));
  if (!claim.ok) return;
  return { product, ...await directorySummary({ clientId, clientSecret }, origin) };
}
