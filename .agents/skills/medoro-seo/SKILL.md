---
name: medoro-seo
description: MEDORO recurring SEO engineering, technical audit, IndexNow submission, PageSpeed Insights monitoring, and content expansion workflow for medoro.in.
---

# MEDORO SEO Engineering & Weekly Growth Runbook

Use this workflow whenever auditing, expanding, or monitoring SEO & AI search visibility for `https://medoro.in`.

## 1. Automated Technical Audit (Live + Local)
1. Run `node scripts/seo-audit.mjs` (set `RUN_PSI=1` to include Mobile PageSpeed Insights LCP/CLS/INP checks).
2. Run Vitest SEO quality gates:
   ```bash
   npx vitest run src/data/seo-data.test.ts src/data/seo-quality.test.ts src/data/blog.test.ts src/data/brand.test.ts src/data/internal-links.test.ts
   ```
3. Fix any duplicate titles, broken links, missing canonicals, accidental `noindex`, or sitemap leaks immediately.

## 2. Webmaster & Analytics Operations
- Internal Console: `/staff/seo` (`super_admin` only) displays live sitemap coverage, real GSC API metrics (when `GSC_ACCESS_TOKEN` is set), integration readiness, on-demand PageSpeed Insights checks (`/api/seo/audit`), and IndexNow batch ping (`/api/seo/indexnow`).
- Key file route: `/indexnow-key.txt` serves `INDEXNOW_KEY` when configured.

## 3. Content & Keyword Expansion Rules
- Features live in `src/data/features.ts` + `src/data/site-links.ts` (`FEATURE_LINKS`).
- Solutions live in `src/data/solutions.ts` + `src/data/site-links.ts` (`SOLUTION_LINKS`).
- Local pages live in `src/data/locations.ts` (avoid thin duplicate city pages; include genuine GST code & state drug regulator context).
- Blog & AEO/GEO buyer guides live in `src/data/blog.ts` (verified capabilities only, >= 250 words, >= 3 H2s, >= 3 FAQs).
- Update `docs/seo/SEO_WEEKLY_REPORT.md` and `docs/seo/SEO_CHANGELOG.md` after every deployment.
