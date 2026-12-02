# Medoro AI service on Cloudflare Containers

Runs the live-call engine (`ai-service/app`) as a container behind a Worker, so nothing depends on a laptop or a Docker host you manage.
The language model (Workers AI), speech recognition (Nova-3) and voice (Azure Speech) are remote APIs, so the image is small: `../Dockerfile.cloud`.

Only the AI service moves. The Medoro app, HRMS and PostgreSQL stay where they are (Vercel + Supabase, or your own host).

## Deploy from GitHub (no local Docker needed)
1. Repo Settings > Secrets and variables > Actions > add: `CLOUDFLARE_API_TOKEN` (permissions: Workers Scripts Edit, Containers Edit, Workers AI Read, Workers Subdomain Read), `CLOUDFLARE_ACCOUNT_ID`, `MEDORO_AI_TOKEN` (`openssl rand -hex 32`), and `AZURE_SPEECH_KEY` (optional for a first deploy).
2. Actions tab > "Deploy AI service to Cloudflare" > Run workflow. It type-checks the Worker, builds the image on the GitHub runner, deploys, sets the runtime secrets, then calls `/health` through the Worker and prints the app settings in the run summary. It never runs on push.

## Deploy from your machine (Docker running)
```bash
npm install
npx wrangler login                       # or set CLOUDFLARE_API_TOKEN with Workers + Containers permissions for the deploy
# edit wrangler.jsonc: set CLOUDFLARE_ACCOUNT_ID (and CF_ASR_LANGUAGE after you test)
npx wrangler secret put CLOUDFLARE_API_TOKEN    # Workers AI permission; rotate the one that was pasted in chat
npx wrangler secret put AZURE_SPEECH_KEY
npx wrangler secret put MEDORO_AI_TOKEN         # openssl rand -hex 32
npx wrangler deploy                             # builds and pushes ../Dockerfile.cloud, then rolls out; the first deploy takes a few minutes
```
Then point the Medoro app at it (app environment, server side):
```
AI_HR_SERVICE_URL=https://medoro-ai.<your-subdomain>.workers.dev
AI_HR_SERVICE_TOKEN=<the same value as MEDORO_AI_TOKEN>
AI_HR_PUBLIC_WS_URL=wss://medoro-ai.<your-subdomain>.workers.dev/realtime
```
Check it: `curl -H "Authorization: Bearer $MEDORO_AI_TOKEN" https://medoro-ai.<subdomain>.workers.dev/health` shows `realtime.cloudflare` / `realtime.speech` stats.

## What to know
- **Cold start.** The container stops after 30 minutes without traffic (`sleepAfter`). The next call starts it again, which takes a few seconds. For zero cold start enable the cron in `wrangler.jsonc` (keeps one instance running; it costs money all day).
- **One instance** (`max_instances: 1`, `RT_MAX_SESSIONS=10`). More concurrent calls than that need session sharding across instances; not built.
- **Not verified end to end.** The Worker type-checks and bundles, and the slim service boots and answers with the cloud backends (tested locally against the real Cloudflare model). The container image has NOT been built or deployed from here (no Docker in that environment), and a live call through the Worker's WebSocket has NOT been tested. Do that before relying on it.
- The old Docker setups (`deploy/ai-host`, `deploy/voice`, Ollama) are untouched and still work as a fallback.
