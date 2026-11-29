# Starts Medoro AI's LIVE voice on this Windows PC (replacing the old voice-only container) and waits until it answers.
#   powershell -ExecutionPolicy Bypass -File scripts\voice\realtime-start.ps1
# Run scripts\voice\setup.ps1 once first (it makes the private key in .env.voice and the Tailscale Funnel address).
#
# MEMORY: Docker Desktop must have at least 5 GB. Check Docker Desktop > Settings > Resources (WSL 2: create C:\Users\<you>\.wslconfig with
#   [wsl2]
#   memory=5GB
#   processors=4
# then run:  wsl --shutdown   and restart Docker Desktop). On an 8 GB PC close heavy apps while a live call is running.
$ErrorActionPreference = "Stop"
# Windows PowerShell 5.1 turns ANY stderr line of a native command (docker prints its normal progress there) into a terminating error
# when ErrorActionPreference is Stop. So docker is run through this helper: stderr is shown as plain text and only the exit code decides.
$script:rc = 0
function Run-Docker {
  $old = $ErrorActionPreference; $ErrorActionPreference = "Continue"
  try { & docker @args 2>&1 | ForEach-Object { "$_" } | Write-Host; $script:rc = $LASTEXITCODE } finally { $ErrorActionPreference = $old }
}
Set-Location (Join-Path $PSScriptRoot "..\..")
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { throw "Docker Desktop is not installed." }
if (-not (Test-Path .env.voice)) { throw ".env.voice not found: run scripts\voice\setup.ps1 first." }
$token = (Get-Content .env.voice | Where-Object { $_ -match "^AI_HR_SERVICE_TOKEN=" } | Select-Object -Last 1) -replace "^AI_HR_SERVICE_TOKEN=", ""
if ($token.Length -lt 24) { throw "No AI_HR_SERVICE_TOKEN in .env.voice: run scripts\voice\setup.ps1 first." }
$old = $ErrorActionPreference; $ErrorActionPreference = "Continue"; $memBytes = [int64](& docker info --format "{{.MemTotal}}" 2>$null); $ErrorActionPreference = $old
if ($memBytes -gt 0 -and $memBytes -lt 4.8GB) { Write-Warning ("Docker only has {0:N1} GB of memory; live voice needs about 5 GB. See the MEMORY note at the top of this script." -f ($memBytes / 1GB)) }
# The old voice-only container uses the same port: stop it first.
Run-Docker compose --env-file .env.voice -f deploy\voice\compose.yml down
Run-Docker compose --env-file .env.voice -f deploy\voice\compose.live.yml up -d --build
if ($script:rc -ne 0) { throw "docker compose up failed (exit code $script:rc). Scroll up for the reason, or run: docker compose --env-file .env.voice -f deploy\voice\compose.live.yml logs --tail 80" }
$port = 8090; $ok = $false
Write-Host "Waiting for the live voice service (the first start downloads about 1.5 GB of models: 5-15 minutes)..."
for ($i = 0; $i -lt 180 -and -not $ok; $i++) {
  try { $h = Invoke-RestMethod -Uri "http://127.0.0.1:$port/health" -Headers @{ Authorization = "Bearer $token" } -TimeoutSec 5; $ok = $true } catch { Start-Sleep -Seconds 5 }
}
if (-not $ok) { throw "The service did not answer within 15 minutes. See: docker compose -f deploy\voice\compose.live.yml logs --tail 80" }
"live voice is up. realtime: " + ($h.realtime | ConvertTo-Json -Compress)
if (-not $h.realtime.asr_installed) { Write-Warning "faster-whisper is not installed in this image." }
$url = (Get-Content .env.voice | Where-Object { $_ -match "^AI_HR_SERVICE_URL=" } | Select-Object -Last 1) -replace "^AI_HR_SERVICE_URL=", ""
if ($url) { "Set this in the Medoro app environment (Vercel) and redeploy:`n  AI_HR_PUBLIC_WS_URL=" + ($url -replace "^https://", "wss://" -replace "/+$", "") + "/realtime" }
else { "Set AI_HR_PUBLIC_WS_URL to your Funnel address with wss:// and /realtime on the end, e.g. wss://<this-pc>.<tailnet>.ts.net:8443/realtime (same host and port as your AI_HR_SERVICE_URL)" }
