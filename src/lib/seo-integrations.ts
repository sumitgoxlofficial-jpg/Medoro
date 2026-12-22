/**
 * Environment-driven configuration and status checks for Search Engine & Analytics integrations.
 * Never fabricates credentials or falls back to placeholder tokens.
 */

export type IntegrationStatusItem = {
  id: string;
  name: string;
  ecosystem: "Google" | "Microsoft" | "Other Search" | "Performance";
  configured: boolean;
  mode: "Connected (Tag/Verification)" | "Connected (API Ready)" | "Available (Public Quota)" | "Not Configured";
  envVars: string[];
  detail: string;
  docsUrl: string;
};

const GA_RE = /^G-[A-Z0-9]{6,20}$/;
const GTM_RE = /^GTM-[A-Z0-9]{5,15}$/;
const CLARITY_RE = /^[a-z0-9]{6,20}$/;
const INDEXNOW_RE = /^[A-Za-z0-9-]{8,128}$/;
const TOKEN_RE = /^[A-Za-z0-9._-]{8,128}$/;

export function getAnalyticsConfig(env: Record<string, string | undefined> = process.env) {
  const gaRaw = env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim() ?? "";
  const gtmRaw = env.NEXT_PUBLIC_GTM_ID?.trim() ?? "";
  const clarityRaw = env.NEXT_PUBLIC_CLARITY_ID?.trim() ?? "";
  return {
    gaId: GA_RE.test(gaRaw) ? gaRaw : null,
    gtmId: GTM_RE.test(gtmRaw) ? gtmRaw : null,
    clarityId: CLARITY_RE.test(clarityRaw) ? clarityRaw : null,
  };
}

export function getVerificationConfig(env: Record<string, string | undefined> = process.env) {
  const googleRaw = env.GOOGLE_SITE_VERIFICATION?.trim() ?? "";
  const bingRaw = env.BING_SITE_VERIFICATION?.trim() ?? "";
  const yandexRaw = env.YANDEX_VERIFICATION?.trim() ?? "";
  return {
    google: TOKEN_RE.test(googleRaw) ? googleRaw : null,
    bing: TOKEN_RE.test(bingRaw) ? bingRaw : null,
    yandex: TOKEN_RE.test(yandexRaw) ? yandexRaw : null,
  };
}

export function getIndexNowKey(env: Record<string, string | undefined> = process.env): string | null {
  const raw = env.INDEXNOW_KEY?.trim() ?? "";
  return INDEXNOW_RE.test(raw) ? raw : null;
}

export function getWebmasterApiConfig(env: Record<string, string | undefined> = process.env) {
  return {
    gscSiteUrl: env.GSC_SITE_URL?.trim() || "sc-domain:medoro.in",
    gscTokenPresent: Boolean(env.GSC_ACCESS_TOKEN?.trim() || env.GSC_SERVICE_ACCOUNT_JSON?.trim()),
    ga4PropertyId: env.GA4_PROPERTY_ID?.trim() || null,
    ga4TokenPresent: Boolean(env.GA4_ACCESS_TOKEN?.trim() || env.GSC_SERVICE_ACCOUNT_JSON?.trim()),
    bingApiKey: env.BING_WEBMASTER_API_KEY?.trim() || null,
    pageSpeedApiKey: env.PAGESPEED_API_KEY?.trim() || null,
  };
}

export function listSeoIntegrations(env: Record<string, string | undefined> = process.env): IntegrationStatusItem[] {
  const analytics = getAnalyticsConfig(env);
  const verify = getVerificationConfig(env);
  const indexNow = getIndexNowKey(env);
  const api = getWebmasterApiConfig(env);

  return [
    {
      id: "gsc-verify",
      name: "Google Search Console (Ownership Verification)",
      ecosystem: "Google",
      configured: Boolean(verify.google),
      mode: verify.google ? "Connected (Tag/Verification)" : "Not Configured",
      envVars: ["GOOGLE_SITE_VERIFICATION"],
      detail: verify.google ? "HTML meta verification active on root layout (prefer DNS TXT for domain property)." : "Add GOOGLE_SITE_VERIFICATION (or verify sc-domain:medoro.in via Cloudflare DNS TXT).",
      docsUrl: "https://search.google.com/search-console/",
    },
    {
      id: "gsc-api",
      name: "Google Search Console Search Analytics API",
      ecosystem: "Google",
      configured: api.gscTokenPresent,
      mode: api.gscTokenPresent ? "Connected (API Ready)" : "Not Configured",
      envVars: ["GSC_SITE_URL", "GSC_ACCESS_TOKEN or GSC_SERVICE_ACCOUNT_JSON"],
      detail: api.gscTokenPresent ? `Configured for ${api.gscSiteUrl}.` : "Requires OAuth/service account read access on Search Console property.",
      docsUrl: "https://developers.google.com/webmaster-tools",
    },
    {
      id: "ga4",
      name: "Google Analytics 4 (Measurement & Data API)",
      ecosystem: "Google",
      configured: Boolean(analytics.gaId),
      mode: analytics.gaId && api.ga4PropertyId && api.ga4TokenPresent ? "Connected (API Ready)" : analytics.gaId ? "Connected (Tag/Verification)" : "Not Configured",
      envVars: ["NEXT_PUBLIC_GA_MEASUREMENT_ID", "GA4_PROPERTY_ID", "GA4_ACCESS_TOKEN"],
      detail: analytics.gaId ? `GA4 stream ${analytics.gaId} active on public routes.` : "Set NEXT_PUBLIC_GA_MEASUREMENT_ID (G-...) in Render environment variables.",
      docsUrl: "https://analytics.google.com/",
    },
    {
      id: "gtm",
      name: "Google Tag Manager",
      ecosystem: "Google",
      configured: Boolean(analytics.gtmId),
      mode: analytics.gtmId ? "Connected (Tag/Verification)" : "Not Configured",
      envVars: ["NEXT_PUBLIC_GTM_ID"],
      detail: analytics.gtmId ? `Container ${analytics.gtmId} loaded with CSP nonce.` : "Set NEXT_PUBLIC_GTM_ID (GTM-...) if managing tags via GTM.",
      docsUrl: "https://tagmanager.google.com/",
    },
    {
      id: "psi",
      name: "Google PageSpeed Insights API",
      ecosystem: "Performance",
      configured: true,
      mode: api.pageSpeedApiKey ? "Connected (API Ready)" : "Available (Public Quota)",
      envVars: ["PAGESPEED_API_KEY (optional for higher quota)"],
      detail: api.pageSpeedApiKey ? "Dedicated PageSpeed Insights API key configured." : "Uses unauthenticated Google PageSpeed Insights public API quota; add PAGESPEED_API_KEY for scheduled monitoring.",
      docsUrl: "https://pagespeed.web.dev/",
    },
    {
      id: "bing",
      name: "Bing Webmaster Tools & Copilot Discovery",
      ecosystem: "Microsoft",
      configured: Boolean(verify.bing || api.bingApiKey),
      mode: api.bingApiKey ? "Connected (API Ready)" : verify.bing ? "Connected (Tag/Verification)" : "Not Configured",
      envVars: ["BING_SITE_VERIFICATION", "BING_WEBMASTER_API_KEY"],
      detail: verify.bing ? "msvalidate.01 verification tag rendered in root layout." : "Verify via Bing Webmaster Tools (import from GSC or set BING_SITE_VERIFICATION).",
      docsUrl: "https://www.bing.com/webmasters/",
    },
    {
      id: "indexnow",
      name: "IndexNow Instant URL Notification",
      ecosystem: "Microsoft",
      configured: Boolean(indexNow),
      mode: indexNow ? "Connected (API Ready)" : "Not Configured",
      envVars: ["INDEXNOW_KEY"],
      detail: indexNow ? "Key served at /indexnow-key.txt and live submission enabled via /api/seo/indexnow." : "Set INDEXNOW_KEY (min 8 hex/alphanumeric chars) to enable instant Bing/Yandex/Seznam pings.",
      docsUrl: "https://www.indexnow.org/",
    },
    {
      id: "clarity",
      name: "Microsoft Clarity",
      ecosystem: "Microsoft",
      configured: Boolean(analytics.clarityId),
      mode: analytics.clarityId ? "Connected (Tag/Verification)" : "Not Configured",
      envVars: ["NEXT_PUBLIC_CLARITY_ID"],
      detail: analytics.clarityId ? `Clarity project ${analytics.clarityId} active on public routes.` : "Set NEXT_PUBLIC_CLARITY_ID for heatmaps and session behaviour.",
      docsUrl: "https://clarity.microsoft.com/",
    },
    {
      id: "yandex",
      name: "Yandex Webmaster",
      ecosystem: "Other Search",
      configured: Boolean(verify.yandex),
      mode: verify.yandex ? "Connected (Tag/Verification)" : "Not Configured",
      envVars: ["YANDEX_VERIFICATION"],
      detail: verify.yandex ? "yandex-verification meta tag rendered in root layout." : "Optional international verification token.",
      docsUrl: "https://webmaster.yandex.com/",
    },
  ];
}
