# Medoro live-voice AI host (separate Linux server)

**Status: written and syntax-checked, NOT yet run on a real server** (the build sandbox has no Docker daemon). Run it, and send back any error.

## What you need
* An Ubuntu 22.04/24.04 server: 4+ vCPU, **8 GB RAM**, ~6 GB free disk, public IP, outbound internet (GitHub and Hugging Face for the first model download).
* A domain name for it (e.g. `ai.yourcompany.com`) with a DNS **A record** pointing at the server; ports **80 and 443** open.
* This repository on the server (`git clone` it).

## Install (one command, as root)
```bash
sudo bash deploy/ai-host/install.sh ai.yourcompany.com
```
It installs Docker if missing, creates the private key in `deploy/ai-host/.env`, builds and starts the service (torch-free ONNX voice + faster-whisper for Hindi),
gets an HTTPS certificate automatically, waits until `/health` answers, and prints:
```
AI_HR_SERVICE_URL=https://ai.yourcompany.com
AI_HR_SERVICE_TOKEN=...
AI_HR_PUBLIC_WS_URL=wss://ai.yourcompany.com/realtime
```
Put those three in the Medoro app's environment (Vercel → Settings → Environment Variables) and redeploy the app. Then: HRMS → Chats → Naina → 🎙️ Live.

## Notes
* First start downloads ~1.5 GB (5-15 min). Later starts reuse the `models` volume.
* `TTS_ENGINE=off` disables the old PyTorch voice used by Naina's non-live replies on this host; the live call uses the ONNX voice.
* One live call at a time is the safe setting on 8 GB; `RT_MAX_SESSIONS=2` in `.env` allows two (slower).
* Logs: `docker compose -f deploy/ai-host/docker-compose.yml logs --tail 80 ai caddy`. Update: `git pull && docker compose -f deploy/ai-host/docker-compose.yml up -d --build`.
* Security: only 80/443 are exposed; the service listens inside Docker; the token never leaves `.env`; no audio is stored.
* Measure it: `docker compose exec ai python /srv/scripts/benchmark_tts.py --spawn` (TTS) and a real call; see `voice-engine/reports/E2E_REAL_MODELS.md`.
