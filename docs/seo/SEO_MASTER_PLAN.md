# MEDORO — Master SEO & AI Search Optimization Plan

**Organization:** MEDORO Technologies (`https://medoro.in`)
**Hosting & Edge:** Render (`medoro-app` standalone Docker, Singapore region) behind Cloudflare DNS/CDN; PostgreSQL & Storage on Supabase
**Scope:** Entire public-facing `medoro.in` ecosystem across Hospitals (HMS), Hospital Automation, PharmaFlow, Pharmacy Management, Distribution ERP, and GlobalCare AI

---

## 1. Strategic Objectives
Compete sustainably for first-page and top-three organic positions across Indian commercial healthcare software queries, while ensuring clean citation readiness in Google AI Overviews, Google AI Mode, ChatGPT Search, Perplexity, and Microsoft Copilot — **without** fabricated metrics, thin doorway pages, or unverified regulatory claims.

## 2. Product Pillars & Verified Positioning
1. **Medoro HMS (`/hospital`)**: Multi-hospital UHID & EHR, OPD queues, Doctor Desk, LIS specimen barcoding, RIS/PACS, OT & Blood Bank, IPD/ICU & ER triage, TPA/GST billing, 49 RBAC+ABAC permissions, on-premise Docker sync, and ABDM M1–M3 sandbox architecture (live NHA exchange requires facility onboarding).
2. **Medoro Hospital Automation (`/hospital/automation`)**: Official WhatsApp Business Cloud API appointment scheduling against `DoctorSchedule`, live OPD token updates, diagnostic test scheduling (pathology/X-Ray/CT/MRI), automated reminders, and OTP+UHID-locked digital report links.
3. **Medoro PharmaFlow (`/pharmaflow`)**: Connected hospital pharmacy flow from Doctor Desk (or standalone HMIS via FHIR R4 / HL7 v2 / REST) e-prescriptions to FEFO reservation, patient pickup slot selection, billing separation, waiting-hall TV tokens, and dispensing.
4. **Medoro Pharmacy (`/pharmacy`)**: Keyboard-first medical store POS, FEFO batch & expiry control, GSTR-1/3B summaries, Schedule H1/X/NDPS registers, AI distributor CSV/Excel/PDF bill import, encrypted Google Drive backups, offline sync, English & हिंदी.
5. **Medoro Distribution (`/distribution`)**: Wholesale pharma ERP for distributors, stockists, and C&F agents covering credit control, up to 20 godowns, quantity schemes, mobile picking/dispatch, expiry claims, collections, and free chemist portal.
6. **Medoro GlobalCare AI (`/globalcare`)**: Multi-tenant international patient & medical value travel OS featuring a free guest multi-currency cost estimator + PDF, verified NABH/JCI hospital registry, DPDP consent-gated AI report structuring, and post-return recovery coordination.

## 3. Technical Architecture Summary
- **Metadata Engine (`src/lib/seo.ts`)**: Canonical URLs, OpenGraph (`en_IN`), Twitter large cards, JSON-LD `Organization` + `WebSite` (`SearchAction`) + `SoftwareApplication` + `WebApplication` + `BlogPosting` + `VideoObject` + `FAQPage` + `BreadcrumbList` + `ItemList`.
- **Crawler & Sitemap Controls (`src/app/robots.ts`, `src/app/sitemap.ts`, `src/app/video-sitemap.xml/route.ts`)**: Explicit allow for traditional search and AI discovery crawlers (`OAI-SearchBot`, `ChatGPT-User`, `PerplexityBot`, `Claude-SearchBot`), strict disallow + `noindex` on `/app`, `/staff`, `/hms`, `/dist`, `/portal`, `/globalcare/portal`, `/api`, and `(auth)` routes.
- **Integrations (`src/lib/seo-integrations.ts`)**: Environment-driven Google/Bing/Yandex verification meta tags, CSP-nonce-compliant GA4/GTM/Clarity scripts (public paths only), `/indexnow-key.txt` + `/api/seo/indexnow`, and `/staff/seo` admin dashboard.
- **Automated Quality Gates**: `src/data/seo-quality.test.ts`, `src/data/seo-data.test.ts`, `src/data/blog.test.ts`, `src/data/internal-links.test.ts`, `scripts/seo-audit.mjs`, and Monday weekly GitHub Action (`.github/workflows/seo-weekly.yml`).
