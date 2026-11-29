# Stops the voice service cleanly (open calls are told the call ended; models are released).
Set-Location (Join-Path $PSScriptRoot "..\..")
docker compose --env-file .env.voice -f deploy\voice\compose.yml stop -t 25
"stopped."
