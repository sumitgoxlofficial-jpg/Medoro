# Starts (or restarts) Medoro AI's live voice service on this Windows PC and waits until it answers.
#   powershell -ExecutionPolicy Bypass -File scripts\voice\realtime-start.ps1
# Run scripts\voice\setup.ps1 once first (it makes the private key and the container). This only starts/health-checks.
# 8 GB machine: Whisper base (int8) ~0.4 GB + Kokoro ~1.3 GB + this service; leave RT_MAX_SESSIONS=1 or 2 and close other heavy apps.
$ErrorActionPreference = "Stop"
Set-Location (Join-Path $PSScriptRoot "..\..")
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { throw "Docker Desktop is not installed." }
$token = (Get-Content .env.voice | Where-Object { $_ -match "^AI_HR_SERVICE_TOKEN=" } | Select-Object -Last 1) -replace "^AI_HR_SERVICE_TOKEN=", ""
if ($token.Length -lt 24) { throw "No AI_HR_SERVICE_TOKEN in .env.voice: run scripts\voice\setup.ps1 first." }
docker compose --env-file .env.voice -f deploy\voice\compose.yml up -d
$port = 8090; $ok = $false
for ($i = 0; $i -lt 60 -and -not $ok; $i++) {
  try { $h = Invoke-RestMethod -Uri "http://127.0.0.1:$port/health" -Headers @{ Authorization = "Bearer $token" } -TimeoutSec 3; $ok = $true } catch { Start-Sleep -Seconds 2 }
}
if (-not $ok) { throw "The voice service did not answer on port $port within 2 minutes. See: docker compose -f deploy\voice\compose.yml logs --tail 50" }
"voice service is up. realtime: " + ($h.realtime | ConvertTo-Json -Compress)
if (-not $h.realtime.asr_installed) { Write-Warning "Speech recognition (faster-whisper) is not installed in this image: live calls need the full image (ai-service/requirements.txt), not the voice-only one." }
