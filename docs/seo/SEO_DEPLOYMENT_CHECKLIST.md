# MEDORO — SEO Deployment & Release Checklist

Run through this checklist on every SEO or public website release:

1. **Automated Pre-Merge CI Checks (`pnpm test` + `pnpm lint` + `pnpm typecheck`):**
   - [ ] `src/data/seo-quality.test.ts` passes (sitemap URLs, private disallows, unique titles, no double suffixes).
   - [ ] `src/data/seo-data.test.ts` passes (title `<= 70` chars, description `110–165` chars, internal links match).
   - [ ] `src/data/blog.test.ts` passes (word count `>= 250`, valid dates, >= 3 H2s & FAQs, links resolve).
   - [ ] `src/data/internal-links.test.ts` passes (zero dead static `href`).
   - [ ] `src/lib/i18n-coverage.test.ts` passes (every `t()` string has Hindi parity).
   - [ ] `src/server/security-headers.test.ts` passes (nonce CSP intact; analytics scripts allowed only on public pages when configured).
2. **Post-Deploy Production Verification (`https://medoro.in`):**
   - [ ] Run `SEO_BASE_URL=https://medoro.in RUN_PSI=1 node scripts/seo-audit.mjs` — confirm `0` errors.
   - [ ] Verify `/sitemap.xml` returns HTTP 200 and includes `/globalcare` and all new routes.
   - [ ] Verify `/video-sitemap.xml` returns HTTP 200.
   - [ ] Verify `/robots.txt` returns HTTP 200 and disallows `/app`, `/staff`, `/hms`, `/dist`, `/portal`, `/globalcare/portal`, `/signin`, `/signup`.
   - [ ] Trigger `POST /api/seo/indexnow` (or use `/staff/seo`) once `INDEXNOW_KEY` is configured on Render.
3. **Owner Account Authorizations (One-Time Setup):**
   - [ ] Verify `sc-domain:medoro.in` in Google Search Console via Cloudflare DNS TXT (or `GOOGLE_SITE_VERIFICATION` env var).
   - [ ] Configure `NEXT_PUBLIC_GA_MEASUREMENT_ID` (`G-...`) in Render `medoro-app`.
   - [ ] Import GSC property into Bing Webmaster Tools and set `INDEXNOW_KEY` in Render `medoro-app` + GitHub Actions `CRON_SECRET`.
   - [ ] Verify `/staff/seo` shows `Connected` status for configured platforms.
