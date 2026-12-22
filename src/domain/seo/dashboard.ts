import "server-only";
import sitemap from "@/app/sitemap";
import { POSTS } from "@/data/blog";
import { COMPARISONS } from "@/data/comparisons";
import { FEATURES } from "@/data/features";
import { LOCATIONS } from "@/data/locations";
import { SOLUTIONS } from "@/data/solutions";
import { TOOLS } from "@/data/tools";
import { ALL_VIDEOS } from "@/data/tour-videos";
import { LANDINGS } from "@/components/site/landing-data";
import { SITE_URL, absoluteUrl } from "@/lib/seo";
import { getIndexNowKey, getWebmasterApiConfig, listSeoIntegrations } from "@/lib/seo-integrations";

export type SeoInventorySummary = {
  totalSitemapUrls: number;
  videoSitemapUrls: number;
  breakdown: { label: string; count: number }[];
  metadataCompliance: { checked: number; warnings: string[] };
  integrations: ReturnType<typeof listSeoIntegrations>;
};

export function collectSeoInventory(): SeoInventorySummary {
  const urls = sitemap();
  const warnings: string[] = [];

  for (const f of FEATURES) {
    if (`${f.title} | Medoro`.length > 70) warnings.push(`Feature title > 70 chars: /features/${f.slug}`);
    if (f.description.length > 165) warnings.push(`Feature description > 165 chars: /features/${f.slug}`);
  }
  for (const s of SOLUTIONS) {
    if (`${s.title} | Medoro`.length > 70) warnings.push(`Solution title > 70 chars: /solutions/${s.slug}`);
    if (s.description.length > 165) warnings.push(`Solution description > 165 chars: /solutions/${s.slug}`);
  }
  for (const p of POSTS) {
    if (`${p.title} | Medoro`.length > 80) warnings.push(`Blog title > 80 chars: /blog/${p.slug}`);
    if (p.description.length > 170) warnings.push(`Blog description > 170 chars: /blog/${p.slug}`);
  }

  return {
    totalSitemapUrls: urls.length,
    videoSitemapUrls: ALL_VIDEOS.length,
    breakdown: [
      { label: "Core Product & Vertical Pages", count: 8 },
      { label: "Search Landing Pillars", count: LANDINGS.length },
      { label: "Feature Deep-Dives", count: FEATURES.length },
      { label: "Industry & Facility Solutions", count: SOLUTIONS.length },
      { label: "Software Comparisons", count: COMPARISONS.length },
      { label: "Free Interactive Tools", count: TOOLS.length },
      { label: "City & State Local SEO Pages", count: LOCATIONS.length },
      { label: "Blog & AEO Buyer Guides", count: POSTS.length },
      { label: "Video Walkthrough Watch Pages", count: ALL_VIDEOS.length },
    ],
    metadataCompliance: {
      checked: FEATURES.length + SOLUTIONS.length + COMPARISONS.length + TOOLS.length + LANDINGS.length + POSTS.length,
      warnings,
    },
    integrations: listSeoIntegrations(),
  };
}

export type ExternalApiReport = {
  connected: boolean;
  source: string;
  message: string;
  rows: { key: string; clicks?: number; impressions?: number; ctr?: number; position?: number; sessions?: number }[];
};

/** Queries Google Search Console Search Analytics API only when GSC_ACCESS_TOKEN is configured. */
export async function fetchGscPerformance(days = 28): Promise<ExternalApiReport> {
  const cfg = getWebmasterApiConfig();
  const token = process.env.GSC_ACCESS_TOKEN?.trim();
  if (!token) {
    return {
      connected: false,
      source: "Google Search Console API",
      message: "Not Connected — authorize GSC_ACCESS_TOKEN in Render environment or view directly in Search Console.",
      rows: [],
    };
  }
  const end = new Date();
  const start = new Date(Date.now() - days * 86_400_000);
  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  const endpoint = `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(cfg.gscSiteUrl)}/searchAnalytics/query`;
  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ startDate: fmt(start), endDate: fmt(end), dimensions: ["query"], rowLimit: 25 }),
      cache: "no-store",
    });
    if (!res.ok) {
      return { connected: false, source: "Google Search Console API", message: `GSC API responded HTTP ${res.status}.`, rows: [] };
    }
    const json = (await res.json()) as { rows?: { keys?: string[]; clicks?: number; impressions?: number; ctr?: number; position?: number }[] };
    return {
      connected: true,
      source: `Google Search Console (${cfg.gscSiteUrl})`,
      message: `Live ${days}-day query data fetched from Google Search Console API.`,
      rows: (json.rows ?? []).map((r) => ({
        key: r.keys?.[0] ?? "(query)",
        clicks: r.clicks ?? 0,
        impressions: r.impressions ?? 0,
        ctr: Number(((r.ctr ?? 0) * 100).toFixed(2)),
        position: Number((r.position ?? 0).toFixed(1)),
      })),
    };
  } catch (e) {
    return { connected: false, source: "Google Search Console API", message: `GSC request failed: ${String(e)}`, rows: [] };
  }
}

/** Runs a live PageSpeed Insights audit on an allowed https://medoro.in URL. */
export async function runLivePageAudit(targetPath: string) {
  const cleanPath = targetPath.startsWith("/") ? targetPath : `/${targetPath}`;
  const targetUrl = absoluteUrl(cleanPath);
  if (!targetUrl.startsWith(SITE_URL)) {
    throw new Error("Target path must stay inside the MEDORO public domain.");
  }

  const res = await fetch(targetUrl, { redirect: "manual", cache: "no-store" });
  const html = await res.text();
  const title = (html.match(/<title>([^<]*)<\/title>/i) || [])[1] ?? "";
  const description =
    (html.match(/<meta[^>]+name="description"[^>]+content="([^"]*)"/i) ||
      html.match(/<meta[^>]+content="([^"]*)"[^>]+name="description"/i) ||
      [])[1] ?? "";
  const canonical = (html.match(/<link[^>]+rel="canonical"[^>]+href="([^"]*)"/i) || [])[1] ?? "";
  const h1Count = (html.match(/<h1[\s>]/gi) || []).length;
  const ldCount = (html.match(/application\/ld\+json/gi) || []).length;

  let psi: {
    available: boolean;
    performanceScore?: number | null;
    seoScore?: number | null;
    lcp?: string | null;
    cls?: string | null;
    inp?: string | null;
    note?: string;
  } = { available: false };

  const apiKey = getWebmasterApiConfig().pageSpeedApiKey;
  const psiEndpoint = `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=${encodeURIComponent(targetUrl)}&category=performance&category=seo&strategy=mobile${apiKey ? `&key=${encodeURIComponent(apiKey)}` : ""}`;
  try {
    const pRes = await fetch(psiEndpoint, { cache: "no-store", signal: AbortSignal.timeout(30_000) });
    if (pRes.ok) {
      const pJson = (await pRes.json()) as {
        lighthouseResult?: {
          categories?: { performance?: { score?: number }; seo?: { score?: number } };
          audits?: Record<string, { displayValue?: string }>;
        };
      };
      const cats = pJson.lighthouseResult?.categories;
      const audits = pJson.lighthouseResult?.audits;
      psi = {
        available: true,
        performanceScore: cats?.performance?.score != null ? Math.round(cats.performance.score * 100) : null,
        seoScore: cats?.seo?.score != null ? Math.round(cats.seo.score * 100) : null,
        lcp: audits?.["largest-contentful-paint"]?.displayValue ?? null,
        cls: audits?.["cumulative-layout-shift"]?.displayValue ?? null,
        inp: audits?.["interaction-to-next-paint"]?.displayValue ?? audits?.["total-blocking-time"]?.displayValue ?? null,
      };
    } else {
      psi = { available: false, note: `PageSpeed API HTTP ${pRes.status}` };
    }
  } catch (e) {
    psi = { available: false, note: `PageSpeed check unavailable: ${String(e)}` };
  }

  return {
    url: targetUrl,
    status: res.status,
    title,
    titleLength: title.length,
    descriptionLength: description.length,
    canonical,
    h1Count,
    jsonLdBlocks: ldCount,
    psi,
  };
}

/** Submits canonical public URLs to IndexNow (Bing / Yandex / Seznam) when INDEXNOW_KEY is configured. */
export async function submitIndexNowBatch(paths?: string[]) {
  const key = getIndexNowKey();
  if (!key) {
    return { ok: false, status: 400, message: "INDEXNOW_KEY is not configured in environment variables.", submitted: 0 };
  }
  const host = new URL(SITE_URL).host;
  const allUrls = paths?.length
    ? paths.map((p) => absoluteUrl(p)).filter((u) => u.startsWith(SITE_URL))
    : sitemap()
        .map((e) => e.url)
        .filter((u) => u.startsWith(SITE_URL));

  const urlList = allUrls.slice(0, 10000);
  const res = await fetch("https://api.indexnow.org/indexnow", {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({
      host,
      key,
      keyLocation: absoluteUrl("/indexnow-key.txt"),
      urlList,
    }),
  });
  return {
    ok: res.ok,
    status: res.status,
    message: res.ok ? `Submitted ${urlList.length} canonical URLs to IndexNow.` : `IndexNow rejected request (HTTP ${res.status}).`,
    submitted: urlList.length,
  };
}
