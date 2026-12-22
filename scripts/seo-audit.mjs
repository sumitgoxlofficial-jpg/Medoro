#!/usr/bin/env node
/**
 * Live technical SEO & PageSpeed Insights audit script for medoro.in (or BASE_URL).
 * Never invents rankings, traffic, or external metrics — measures actual HTTP, HTML, XML, and PSI responses.
 */
import fs from "node:fs";

const BASE = (process.env.SEO_BASE_URL || "https://medoro.in").replace(/\/+$/, "");
const REPORT_PATH = process.env.SEO_REPORT_OUT || "";

const COMMERCIAL_PATHS = [
  "/",
  "/hospital",
  "/hospital/automation",
  "/pharmaflow",
  "/pharmacy",
  "/distribution",
  "/globalcare",
  "/about-medoro",
  "/blog",
  "/features",
  "/solutions",
  "/compare",
  "/tools",
  "/videos",
];

const NOINDEX_PATHS = ["/search", "/signin", "/globalcare/portal"];

async function fetchHtml(path) {
  const url = `${BASE}${path}`;
  const t0 = Date.now();
  const res = await fetch(url, { redirect: "manual" });
  const ms = Date.now() - t0;
  const html = await res.text();
  const title = (html.match(/<title>([^<]*)<\/title>/i) || [])[1] || "";
  const desc =
    (html.match(/<meta[^>]+name="description"[^>]+content="([^"]*)"/i) ||
      html.match(/<meta[^>]+content="([^"]*)"[^>]+name="description"/i) ||
      [])[1] || "";
  const canonical = (html.match(/<link[^>]+rel="canonical"[^>]+href="([^"]*)"/i) || [])[1] || "";
  const robotsMeta = (html.match(/<meta[^>]+name="robots"[^>]+content="([^"]*)"/i) || [])[1] || "";
  const h1Count = (html.match(/<h1[\s>]/gi) || []).length;
  const ldCount = (html.match(/application\/ld\+json/gi) || []).length;
  return { path, status: res.status, ms, title, titleLen: title.length, descLen: desc.length, canonical, robotsMeta, h1Count, ldCount };
}

async function fetchPsi(path) {
  const target = `${BASE}${path}`;
  const apiKey = process.env.PAGESPEED_API_KEY?.trim();
  const endpoint = `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=${encodeURIComponent(target)}&category=performance&category=seo&strategy=mobile${apiKey ? `&key=${encodeURIComponent(apiKey)}` : ""}`;
  try {
    const res = await fetch(endpoint, { signal: AbortSignal.timeout(45_000) });
    if (!res.ok) return { path, ok: false, status: res.status };
    const data = await res.json();
    const cats = data.lighthouseResult?.categories || {};
    const audits = data.lighthouseResult?.audits || {};
    return {
      path,
      ok: true,
      perf: cats.performance?.score != null ? Math.round(cats.performance.score * 100) : null,
      seo: cats.seo?.score != null ? Math.round(cats.seo.score * 100) : null,
      lcp: audits["largest-contentful-paint"]?.displayValue || null,
      cls: audits["cumulative-layout-shift"]?.displayValue || null,
    };
  } catch (e) {
    return { path, ok: false, error: String(e) };
  }
}

(async () => {
  const errors = [];
  const results = [];
  for (const p of COMMERCIAL_PATHS) {
    const r = await fetchHtml(p);
    results.push(r);
    if (r.status !== 200) errors.push(`${p}: expected HTTP 200, got ${r.status}`);
    if (r.title.includes("· Medoro · Medoro")) errors.push(`${p}: duplicate brand suffix in title`);
    if (r.titleLen === 0 || r.titleLen > 75) errors.push(`${p}: title length out of range (${r.titleLen})`);
    if (r.descLen < 90 || r.descLen > 170) errors.push(`${p}: meta description length out of range (${r.descLen})`);
    if (r.h1Count < 1) errors.push(`${p}: missing H1`);
    if (r.ldCount < 1) errors.push(`${p}: missing JSON-LD`);
  }

  for (const p of NOINDEX_PATHS) {
    const r = await fetchHtml(p);
    if (r.status === 200 && !/noindex/i.test(r.robotsMeta)) {
      errors.push(`${p}: HTTP 200 without noindex directive`);
    }
  }

  const smRes = await fetch(`${BASE}/sitemap.xml`);
  const smXml = await smRes.text();
  const smLocs = [...smXml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  if (smRes.status !== 200 || smLocs.length < 100) errors.push(`sitemap.xml invalid (${smRes.status}, ${smLocs.length} URLs)`);

  const vsmRes = await fetch(`${BASE}/video-sitemap.xml`);
  const vsmXml = await vsmRes.text();
  const vsmLocs = [...vsmXml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  if (vsmRes.status !== 200 || vsmLocs.length < 10) errors.push(`video-sitemap.xml invalid (${vsmRes.status}, ${vsmLocs.length} URLs)`);

  const rbRes = await fetch(`${BASE}/robots.txt`);
  const rbTxt = await rbRes.text();
  if (rbRes.status !== 200 || !rbTxt.includes("Sitemap:")) errors.push("robots.txt invalid");

  const llmsRes = await fetch(`${BASE}/llms.txt`);
  const llmsTxt = await llmsRes.text();
  if (llmsRes.status !== 200 || !llmsTxt.includes("https://medoro.in/")) errors.push(`llms.txt invalid (${llmsRes.status})`);

  const psiSummary = [];
  if (process.env.RUN_PSI === "1") {
    for (const p of ["/", "/hospital", "/pharmacy", "/globalcare"]) {
      psiSummary.push(await fetchPsi(p));
    }
  }

  const md = [
    `# MEDORO Live SEO Audit (${new Date().toISOString().slice(0, 10)})`,
    "",
    `- Target: \`${BASE}\``,
    `- Canonical Sitemap URLs: **${smLocs.length}**`,
    `- Video Sitemap URLs: **${vsmLocs.length}**`,
    `- Errors Found: **${errors.length}**`,
    "",
    "## Commercial Pages",
    "| Path | HTTP | Latency (ms) | Title Len | Desc Len | H1 | JSON-LD |",
    "|---|---:|---:|---:|---:|---:|---:|",
    ...results.map((r) => `| \`${r.path}\` | ${r.status} | ${r.ms} | ${r.titleLen} | ${r.descLen} | ${r.h1Count} | ${r.ldCount} |`),
    "",
    ...(psiSummary.length
      ? [
          "## Mobile PageSpeed Insights",
          "| Path | Performance | SEO | LCP | CLS |",
          "|---|---:|---:|---|---|",
          ...psiSummary.map((x) => (x.ok ? `| \`${x.path}\` | ${x.perf ?? "—"} | ${x.seo ?? "—"} | ${x.lcp ?? "—"} | ${x.cls ?? "—"} |` : `| \`${x.path}\` | Err (${x.status || x.error}) | — | — | — |`)),
        ]
      : []),
    ...(errors.length ? ["## Errors", ...errors.map((e) => `- ${e}`)] : []),
  ].join("\n");

  if (REPORT_PATH) fs.writeFileSync(REPORT_PATH, md, "utf8");
  console.log(md);
  if (errors.length) process.exit(1);
})();
