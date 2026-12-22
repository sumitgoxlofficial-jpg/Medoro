# MEDORO — Search Engine, Webmaster & Analytics Integrations

**Principle:** Every external search engine and analytics integration is strictly opt-in via Render environment variables (`medoro-app`), CSP-nonce protected (`src/server/security-headers.ts`), and blocked from loading on private clinical/billing paths (`/app`, `/staff`, `/hms`, `/dist`, `/portal`, `/globalcare/portal`). Zero credentials are stored in Git.

---

## 1. Platform Integration Matrix & Connection Status

| Platform | Code Support Status | Owner Action Required in Render / DNS / Portal |
|---|---|---|
| **Google Search Console (Ownership)** | Ready (`GOOGLE_SITE_VERIFICATION` meta tag in `src/app/layout.tsx`) | Recommended: Add Domain Property `sc-domain:medoro.in` using Cloudflare DNS TXT record, OR paste token into `GOOGLE_SITE_VERIFICATION` on Render (`medoro-app`). Submit `https://medoro.in/sitemap.xml` and `https://medoro.in/video-sitemap.xml`. |
| **Google Search Console API** | Ready (`src/domain/seo/dashboard.ts`) | Connect read-only OAuth/service account token in `GSC_ACCESS_TOKEN` + `GSC_SITE_URL=sc-domain:medoro.in` to stream live 28-day queries, clicks, impressions, CTR and position into `/staff/seo`. |
| **Google Analytics 4 (GA4)** | Ready (`NEXT_PUBLIC_GA_MEASUREMENT_ID` + `trackSeoEvent()` in `src/lib/analytics.ts`) | Create GA4 web stream for `https://medoro.in` and set `NEXT_PUBLIC_GA_MEASUREMENT_ID=G-...` in Render (`medoro-app`). Optionally add `GA4_PROPERTY_ID` & `GA4_ACCESS_TOKEN`. |
| **Google Tag Manager (GTM)** | Ready (`NEXT_PUBLIC_GTM_ID`) | Optional if managing tags via GTM; set `NEXT_PUBLIC_GTM_ID=GTM-...` in Render. |
| **Bing Webmaster Tools** | Ready (`BING_SITE_VERIFICATION` `msvalidate.01` meta tag) | Sign in to Bing Webmaster Tools, import verified GSC property `https://medoro.in` (or set `BING_SITE_VERIFICATION`), and submit both XML sitemaps. |
| **IndexNow (Bing, Yandex, Seznam)** | Ready (`/indexnow-key.txt` + `POST /api/seo/indexnow`) | Generate a 32-char hex string, set `INDEXNOW_KEY=<your-key>` on Render (`medoro-app`), and trigger IndexNow from `/staff/seo` or weekly GitHub Action (`CRON_SECRET`). |
| **Microsoft Clarity** | Ready (`NEXT_PUBLIC_CLARITY_ID`) | Create Clarity project for `medoro.in` and set `NEXT_PUBLIC_CLARITY_ID` in Render (`medoro-app`). |
| **Yandex Webmaster** | Ready (`YANDEX_VERIFICATION`) | Optional: set `YANDEX_VERIFICATION` in Render if tracking Yandex search. |
| **Google PageSpeed Insights API** | Ready (`runLivePageAudit` + `scripts/seo-audit.mjs`) | Works immediately on public quota via `/staff/seo` or GitHub Actions; add optional `PAGESPEED_API_KEY` secret in Render & GitHub Actions for higher rate limits. |
| **Google Business Profile & Bing Places** | Owner Verification Required | Only register verified physical office address (Bokaro Steel City, Jharkhand) if eligible under GBP/Bing guidelines. Never create virtual/unverified city listings. |
| **Baidu Search Resources** | Not Configured | Optional; only relevant if pursuing Mainland China ICP-eligible traffic (currently out of primary India/GlobalCare target scope). |
| **Yahoo / DuckDuckGo / Brave Search / Perplexity / ChatGPT Search** | Crawl & Index Discovery Enabled | Governed by `robots.ts` (`OAI-SearchBot`, `ChatGPT-User`, `PerplexityBot`, `Claude-SearchBot`, Bing & Brave indexes), canonical HTML, and XML sitemaps (`sitemap.xml`, `video-sitemap.xml`). |
