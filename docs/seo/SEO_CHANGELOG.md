# MEDORO — SEO Engineering Changelog

## 2026-12-22 — Initial Autonomous SEO Architecture, Audit Fixes & Content Expansion
- **Technical SEO & Metadata Fixes:**
  - Fixed duplicate `"· Medoro · Medoro"` title suffix on `/legal`, `/partners`, `/hospital/automation`, `/pharmaflow`, and `/start`.
  - Tightened oversized SERP titles and descriptions across `/`, `/hospital`, `/hospital/automation`, `/pharmaflow`, `/pharmacy`, `/distribution`, `/globalcare`, `/partner-with-medoro`, `/about-medoro`, `/blog`, and `/videos`, with matching Hindi translations in `src/lib/hi/`.
  - Added `noindex, nofollow` to `/globalcare/portal` and `(auth)` pages (`signin`, `signin/mfa`, `signup`, `hospital-signup`, `distributor-signup`, `setup`).
  - Expanded `robots.ts` private `Disallow` rules (`/hms`, `/dist`, `/portal`, `/globalcare/portal`, `/signin`, `/signup`, `/pharmacy/dashboard`, etc.) and added AI search discovery rules (`OAI-SearchBot`, `ChatGPT-User`, `PerplexityBot`, `Claude-SearchBot`, `Google-Extended`).
  - Added `/globalcare` and `/start` to `src/app/sitemap.ts`; created `/video-sitemap.xml/route.ts` and referenced it in `robots.ts`.
  - Added canonical 308 redirects in `next.config.ts` (`/about`, `/pricing`, `/demo`, `/automation`, `/hospital-management-software`, `/hospital-erp-software`, `/clinic-management-software`, `/medical-store-billing-software`, `/resources`, `/guides`).
- **Search Engine & Analytics Infrastructure:**
  - Built `src/lib/seo-integrations.ts`, `src/lib/analytics.ts`, `src/components/seo/analytics-scripts.tsx`, conditional public-only CSP rules in `src/server/security-headers.ts`, `/indexnow-key.txt/route.ts`, `/api/seo/indexnow/route.ts`, `/api/seo/audit/route.ts`, and internal `/staff/seo` Admin Dashboard (`super_admin` gated).
- **Keyword Cluster, Schema & Content Expansion:**
  - Enriched `brandGraph().knowsAbout` in `src/lib/seo.ts` and added `SoftwareApplication` JSON-LD on `/globalcare`.
  - Indexed all 6 core MEDORO products and `/videos` in `src/data/site-search.ts`.
  - Added 5 hospital/automation/PharmaFlow/ABDM feature pages (`src/data/features.ts`), 5 industry solution pages (`src/data/solutions.ts`), 3 Eastern India local SEO pages (`bhubaneswar`, `odisha`, `west-bengal` in `src/data/locations.ts`), and 8 AEO/GEO buyer guides (`src/data/blog.ts`).
- **Quality Gates & Persistent Automation:**
  - Created `src/data/seo-quality.test.ts`, `scripts/seo-audit.mjs`, `.github/workflows/seo-weekly.yml`, `.agents/rules/medoro-seo-agent.md`, `.agents/skills/medoro-seo/SKILL.md`, and 10 `docs/seo/*` artifacts.
