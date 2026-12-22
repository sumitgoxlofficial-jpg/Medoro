---
trigger: model_decision
description: Rules for autonomous MEDORO SEO, technical indexing, structured data, AEO/GEO content, and organic growth work on medoro.in.
---

# MEDORO Autonomous SEO & AI Search Engineering Rules

Apply these standards whenever modifying public pages, routes, sitemaps, metadata, JSON-LD, analytics, or SEO documentation for `https://medoro.in`.

## Core Non-Negotiables
1. **Verified Capability Only:** Inspect actual source modules (`src/domain/`, `src/app/`) before publishing feature claims. Distinguish implemented workflows (e.g., ABDM M1–M3 sandbox workflows, WhatsApp Business Cloud API templates, PharmaFlow FHIR/HL7 connectors) from uncertified or owner-pending production credentials.
2. **Never Fabricate Metrics:** Never invent search volumes, keyword rankings, competitor gross margins, customer counts, reviews, aggregate ratings, or certifications. Where GSC/GA4/Bing APIs are unauthenticated, display `Not Connected` or `Data Unavailable`.
3. **Preserve Existing Visual Identity & UX:** Never strip approved animations, Three.js scenes, typography, or layout design systems merely to game synthetic metrics.
4. **Strict Private Boundary Protection:** Keep `/app`, `/staff`, `/hms`, `/dist`, `/portal`, `/api`, `/signin`, `/signup`, `/hospital-signup`, `/distributor-signup`, `/globalcare/portal`, and `/pharmacy/(dashboard|admin|counters|kiosk|orders|reports|book|display|track)` out of `sitemap.xml`, disallowed in `robots.ts`, and marked `noindex`.
5. **Hosting Accuracy:** Production runs on **Render (`medoro-app` Docker) + Cloudflare DNS/CDN** with PostgreSQL/storage on Supabase. Automated CI runs via GitHub Actions (`.github/workflows/ci.yml` and `.github/workflows/seo-weekly.yml`).

## SEO Quality Gates (Run Before Every Public PR)
- Run `npx vitest run src/data/seo-data.test.ts src/data/seo-quality.test.ts src/data/blog.test.ts src/data/brand.test.ts src/data/internal-links.test.ts src/lib/i18n-coverage.test.ts`
- Ensure every new public page uses `pageMetadata()` (or `{ absolute }` title without duplicate `· Medoro` suffixes), title <= 65 chars, meta description 110–160 chars, single clear H1, canonical path, and matching JSON-LD.
- Update `src/data/site-search.ts`, `src/app/sitemap.ts`, `docs/seo/SEO_KEYWORD_MAPPING.csv`, and `docs/seo/SEO_CHANGELOG.md` whenever routes or commercial clusters change.
