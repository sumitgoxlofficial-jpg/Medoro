# Running Medoro on Render (free) with Cloudflare DNS

Render builds the root Dockerfile for the Next.js standalone server. Cloudflare provides DNS and CDN services.
Supabase hosts the database and file storage. See [ABDM sandbox setup](abdm/PRODUCTION_ONBOARDING_GUIDE.md) for the separate test environment.

## 1. Create the service
1. Render dashboard > **New > Blueprint** > pick this repo > it reads `render.yaml` and creates `medoro-app`
   (`medoro-ai` is the separate voice service; skip it if you don't use it).
2. Fill the `sync: false` variables. Use the existing deployment secrets.
   **`HOST_KEY` and `SESSION_SECRET` must stay unchanged**, otherwise sealed integration secrets and existing sessions break.
3. Wait for the first build (Docker build of the Next.js app takes several minutes) and open `https://medoro-app.onrender.com/api/health`.

## 2. Point medoro.in at it (Cloudflare DNS)
1. Cloudflare > **Add a site** > `medoro.in` > Free plan. At your registrar, change the nameservers to the two Cloudflare gives you.
2. Render > `medoro-app` > **Settings > Custom Domains** > add `medoro.in` and `www.medoro.in`; Render shows the DNS targets.
3. Cloudflare DNS: `CNAME www -> medoro-app.onrender.com` and `CNAME @ -> medoro-app.onrender.com` (Cloudflare flattens the root).
   Start with the proxy **off** (grey cloud) until Render shows the certificates as issued, then turn it on and set SSL/TLS to **Full (strict)**.
4. Verify the custom domain serves /api/ready and /sw.js with the expected headers.

## 3. Cron and keep-awake (Render free has neither)
Free instances can sleep after around 15 minutes idle. The Node scheduler runs frequent jobs while the service is awake.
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
Store CRON_SECRET as a Worker secret and match the Render value (at least 16 characters). Check the HTTP status of each scheduled invocation.

## 4. Database migrations
The Dockerfile detects Render at startup and runs Prisma migrate deploy using DATABASE_MIGRATOR_URL, DIRECT_URL or DATABASE_URL in that order.
Use a direct PostgreSQL connection for migrations. Review pending SQL and back up the database before releasing. Confirm /api/ready after startup.
