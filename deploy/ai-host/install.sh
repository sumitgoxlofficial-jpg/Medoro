#!/usr/bin/env bash
# One-command setup of the Medoro live-voice AI host on a fresh Ubuntu server.
#   bash deploy/ai-host/install.sh ai.yourcompany.com
# Before running: point a DNS A record for that name at this server's public IP, and open ports 80 and 443.
# It: installs Docker if missing, makes the private key (kept in deploy/ai-host/.env, never committed), builds and starts the host,
# waits until it answers, and prints the three values to put into the Medoro app's environment (Vercel/hosting settings).
set -euo pipefail
DOMAIN="${1:?usage: install.sh <domain, e.g. ai.yourcompany.com>}"
cd "$(dirname "$0")"
[ "$(id -u)" -eq 0 ] || { echo "run as root (sudo bash install.sh $DOMAIN)"; exit 1; }
mem_mb=$(awk '/MemTotal/ {print int($2/1024)}' /proc/meminfo)
[ "$mem_mb" -ge 7000 ] || echo "WARNING: only ${mem_mb} MB RAM; 8 GB is recommended for live voice (Whisper + Kokoro)."
command -v docker >/dev/null || { curl -fsSL https://get.docker.com | sh; }
if [ ! -f .env ]; then
  umask 077
  printf 'AI_HR_SERVICE_TOKEN=%s\nAI_DOMAIN=%s\nRT_MAX_SESSIONS=2\n' "$(openssl rand -hex 32)" "$DOMAIN" > .env
else
  sed -i "s/^AI_DOMAIN=.*/AI_DOMAIN=$DOMAIN/" .env
fi
TOKEN=$(grep '^AI_HR_SERVICE_TOKEN=' .env | cut -d= -f2)
docker compose up -d --build
echo "Waiting for the AI host (the first start downloads ~1.5 GB of models, 5-15 minutes)..."
for i in $(seq 1 120); do
  if curl -fsS -H "Authorization: Bearer $TOKEN" "https://$DOMAIN/health" -o /tmp/ai-health.json 2>/dev/null; then ok=1; break; fi
  sleep 10
done
[ "${ok:-0}" = 1 ] || { echo "Not answering yet. Check: docker compose logs --tail 80 ai caddy   (DNS must point to this server; ports 80/443 open)"; exit 1; }
echo; cat /tmp/ai-health.json | head -c 600; echo; echo
echo "AI host is up. Put these in the Medoro app environment, then redeploy the app:"
echo "  AI_HR_SERVICE_URL=https://$DOMAIN"
echo "  AI_HR_SERVICE_TOKEN=$TOKEN"
echo "  AI_HR_PUBLIC_WS_URL=wss://$DOMAIN/realtime"
