# Running Medoro on Render (free) with Cloudflare DNS

Why: the Vercel Hobby deployment was disabled (`402 DEPLOYMENT_DISABLED`). Cloudflare Workers' free tier can't run this app
(3 MB worker limit, native `@node-rs/argon2`, `baileys`, long-lived `/api/events`), so the app runs as the root `Dockerfile`
on Render's free web service, with Cloudflare in front for DNS/CDN. The database and file storage stay on Supabase.

## 1. Create the service
1. Render dashboard > **New > Blueprint** > pick this repo > it reads `render.yaml` and creates `medoro-app`
   (`medoro-ai` is the separate voice service; skip it if you don't use it).
2. Fill the `sync: false` variables. Copy values from Vercel > Project > Settings > Environment Variables (Production).
   **`HOST_KEY` and `SESSION_SECRET` must be identical to Vercel's**, otherwise sealed integration secrets and existing sessions break.
3. Wait for the first build (Docker build of the Next.js app takes several minutes) and open `https://medoro-app.onrender.com/api/health`.

## 2. Point medoro.in at it (Cloudflare DNS)
1. Cloudflare > **Add a site** > `medoro.in` > Free plan. At your registrar, change the nameservers to the two Cloudflare gives you.
2. Render > `medoro-app` > **Settings > Custom Domains** > add `medoro.in` and `www.medoro.in`; Render shows the DNS targets.
3. Cloudflare DNS: `CNAME www -> medoro-app.onrender.com` and `CNAME @ -> medoro-app.onrender.com` (Cloudflare flattens the root).
   Start with the proxy **off** (grey cloud) until Render shows the certificates as issued, then turn it on and set SSL/TLS to **Full (strict)**.
4. Remove the domain from the Vercel project (or leave it; DNS decides where traffic goes).

## 3. Cron and keep-awake (Render free has neither)
Free instances sleep after ~15 minutes idle, and Vercel Cron (`/api/cron/tick` daily, `/api/cron/minute` per minute) no longer exists.
Use a free Cloudflare Worker with Cron Triggers (`*/5 * * * *` for keep-awake, `30 21 * * *` for tick):

```js
export default {
  async scheduled(event, env) {
    const h = { Authorization: `Bearer ${env.CRON_SECRET}` };
    await fetch("https://medoro.in/api/health");
    if (event.cron === "30 21 * * *") await fetch("https://medoro.in/api/cron/tick", { headers: h });
  },
};
```
Confirm how `/api/cron/*` expects the secret (see `src/app/api/cron/*/route.ts`) and adjust the header.

## 4. Database migrations
Vercel used to run `prisma migrate deploy` on each production build. Render's free plan has no pre-deploy command, so run
new migrations yourself before merging a PR that adds one:
`DATABASE_URL="<DIRECT_URL value>" pnpm prisma migrate deploy`.
