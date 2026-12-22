# MEDORO — Weekly SEO & Organic Growth Report (Baseline)

**Report Date:** 2026-12-22
**Reporting Period:** Initial Baseline Audit (`https://medoro.in` prior to deploying SEO PR)
**Search Console / GA4 Status:** **Not Connected** (awaiting owner verification/token configuration in Render; zero fabricated numbers below).

---

## 1. Live Baseline Measurements Captured (`2026-12-22` Before Deploy)
- **Live Indexable Sitemap Count Before Changes:** `147` URLs (`/sitemap.xml` HTTP 200; `/globalcare` missing, `/video-sitemap.xml` missing).
- **Sitemaps After Changes (Next Build):** Canonical `sitemap.xml` covers core products (`/`, `/hospital`, `/hospital/automation`, `/pharmaflow`, `/pharmacy`, `/distribution`, `/globalcare`, `/start`), all 7 search landings, **10** feature pages, **9** solution pages, **4** comparisons, **3** free tools, **19** city/state pages, **14** blog guides, plus `/video-sitemap.xml` covering all product walkthroughs.
- **Title / Metadata Regressions Found & Fixed:**
  - Duplicate `"· Medoro · Medoro"` title fixed on `/legal`, `/partners`, `/hospital/automation`, `/pharmaflow`.
  - Descriptions trimmed from 182–360 chars down to 130–159 chars across `/`, `/hospital`, `/hospital/automation`, `/pharmaflow`, `/pharmacy`, `/distribution`, `/globalcare`, `/about-medoro`, `/videos`, `/partner-with-medoro`.

## 2. Organic KPI Baseline
| Metric | Source | Current Baseline Value |
|---|---|---|
| Google Search Console Clicks / Impressions / Avg Position | GSC API | Not Connected (Owner authorization pending) |
| Organic Sessions & Trial Conversions | GA4 Data API | Not Connected (Set `NEXT_PUBLIC_GA_MEASUREMENT_ID`) |
| Bing Clicks & Impressions | Bing Webmaster | Not Connected (Import from GSC or set `BING_SITE_VERIFICATION`) |
| Referring Domains & Domain Authority | Backlink Audit | Requires external backlink tool / GSC Links export |

## 3. Next Monday Actions
1. Deploy merged SEO PR on Render (`medoro-app`).
2. Verify `https://medoro.in/api/ready`, `https://medoro.in/sitemap.xml`, `https://medoro.in/video-sitemap.xml`, and `https://medoro.in/robots.txt`.
3. Owner to add `GOOGLE_SITE_VERIFICATION`, `NEXT_PUBLIC_GA_MEASUREMENT_ID`, `BING_SITE_VERIFICATION`, `INDEXNOW_KEY`, and optionally `NEXT_PUBLIC_CLARITY_ID` in Render -> `medoro-app` -> Environment Variables.
4. Submit `https://medoro.in/sitemap.xml` and `https://medoro.in/video-sitemap.xml` in Google Search Console & Bing Webmaster Tools.
5. Run Monday automated workflow (`.github/workflows/seo-weekly.yml`) to establish post-deploy Mobile PageSpeed Insights baseline scores.
