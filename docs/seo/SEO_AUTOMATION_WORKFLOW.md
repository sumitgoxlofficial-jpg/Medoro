# MEDORO — Autonomous SEO Agent & Weekly Monitoring Workflow

**Schedules Configured:**
1. **CI Quality Gate (`.github/workflows/ci.yml`)**: Every push and pull request runs `pnpm lint && pnpm typecheck` and `pnpm test` including:
   - `src/data/seo-quality.test.ts` (sitemap completeness, no private route leaks, `robots.txt` private disallows, unique titles, no double suffixes, env-honest integration checks)
   - `src/data/seo-data.test.ts` (title <= 70, desc 110–165, footer link consistency, HSN integrity)
   - `src/data/blog.test.ts` (word count >= 250, heading depth, FAQ count, internal link check)
   - `src/data/internal-links.test.ts` (static internal link audit across `src/`)
2. **Weekly Monday SEO & PageSpeed Audit (`.github/workflows/seo-weekly.yml`)**: Runs every **Monday at 03:30 UTC (09:00 AM IST)** and on `workflow_dispatch`:
   - Executes `node scripts/seo-audit.mjs` (`RUN_PSI=1`) against live `https://medoro.in` checking HTTP statuses, titles, descriptions, H1s, canonicals, JSON-LD blocks, `noindex` enforcement on portals/auth, `sitemap.xml`, `video-sitemap.xml`, `robots.txt`, and Mobile PageSpeed Insights LCP/CLS/Performance/SEO scores.
   - Uploads `seo-weekly-audit.md` artifact (90-day retention) and fails the workflow if critical regressions occur.
   - Optionally calls `POST https://medoro.in/api/seo/indexnow` when `CRON_SECRET` & `INDEXNOW_KEY` are configured.
3. **Existing Uptime Check (`.github/workflows/uptime.yml`)**: Monitors `/api/ready` every 10 minutes (`APP_URL` variable).
4. **Antigravity Workspace Configuration**: `.agents/rules/medoro-seo-agent.md` + `.agents/skills/medoro-seo/SKILL.md` preserve recurring audit, content, and quality-gate instructions inside the repository.

## Cadence Summary
- **Daily (Automated):** `/api/ready` uptime check + Render healthcheck.
- **Weekly (Monday Automated + `/staff/seo` Review):** Run/review `.github/workflows/seo-weekly.yml` artifact, inspect Search Console clicks/impressions/CTR once authorized, check position 4–20 keyword opportunities, submit new/updated URLs via IndexNow.
- **Monthly:** Audit content decay across `/blog/*` & `/compare/*`, inspect Core Web Vitals field data (CrUX via PageSpeed Insights), review official directory listings (G2, Capterra, SoftwareSuggest, Techjockey) with owner approval before external submissions.
