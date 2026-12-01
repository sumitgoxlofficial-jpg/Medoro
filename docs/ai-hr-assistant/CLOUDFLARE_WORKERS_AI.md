# Cloudflare Workers AI for live calls

Status: **integration built and exercised against the real API from a cloud container. NOT yet validated with real phone/browser calls, so not
declared production-ready** (see "Before production").

## What changed
- `ai-service/app/realtime/cloudflare_ai.py`: streaming client (OpenAI-compatible `/ai/v1/chat/completions`, SSE).
- `RT_BRAIN=cloudflare` selects it for open-ended live-call replies. The HRMS rule engine, tools, confirmation flow, DB and app are untouched; every
  existing guard in `llm.py` (read-only tools, no invented numbers/URLs, per-sentence validation, barge-in cancel) still wraps the model.
- `CLASSIFY_BACKEND=cloudflare` does the same for `POST /llm/classify`. Ollama stays the default and an optional last-resort fallback (`CF_AI_OLLAMA_FALLBACK=1`).
- Credentials: `CLOUDFLARE_ACCOUNT_ID` / `CLOUDFLARE_API_TOKEN` are read from the AI host's environment only. They never reach the browser (the browser only
  talks to this service over the ticketed WebSocket), are not logged, and are absent from errors and `/health` stats.

## Reliability
First-token timeout (4 s) and overall deadline (15 s); retry only before the first word (429/5xx/timeout/network, jittered backoff, honours Retry-After);
model fallback chain; per-model circuit breaker (3 failures, 60 s cool-down); a failure after words were spoken is never restarted; auth errors fail fast.
When everything fails the caller gets the existing rule reply, so a call never goes silent.

## Quota
Free allocation: 10,000 neurons/day, resets 00:00 UTC; Workers Paid is $0.011 per 1,000 neurons beyond that. Responses carry `usage.neurons`; the client sums
them per UTC day, warns at 80%, and a daily-allocation 429 blocks further calls until the reset (no seconds wasted per turn). Counters (requests, retries,
fallbacks, 429s, timeouts, neurons, TTFT/total p50/p95, per model) are in `GET /health` under `realtime.cloudflare` (health skips the Ollama probe only when both RT_BRAIN and CLASSIFY_BACKEND are `cloudflare`). They are per process and reset on restart;
the dashboard is the source of truth for billing.

## Measured (2026-11-30, cloud container; your network will differ, re-run `scripts/bench_cloudflare.py` on the call host)
| model | TTFT p50 / p95 | total p50 | neurons/reply | notes |
|---|---|---|---|---|
| `@cf/meta/llama-3.1-8b-instruct-fast` | 658 / 699 ms | 807 ms | ~6.9 | **primary**; usable Hinglish; sometimes echoes/garbles the user's phrase |
| `@cf/meta/llama-3.2-3b-instruct` | 540 / 810 ms | 717 ms | ~6.7 | faster but claimed a leave was "approved" with no data; 1 of 6 runs errored. Not used |
| `@cf/meta/llama-3.3-70b-instruct-fp8-fast` | 598 / 1486 ms | 2077 ms | ~48 | better language, ~7x cost; **fallback only** |
| `@cf/google/gemma-4-26b-a4b-it`, `@cf/zai-org/glm-4.7-flash` | n/a | n/a | n/a | reasoning models: empty `content` / timeouts. Not usable as-is |

Through the real `LocalLLM` guards (6 requests): first spoken sentence 520-630 ms after the request, 0 failures. ~7 neurons/reply means the free tier
covers roughly 1,400 LLM replies/day; rule-handled turns cost nothing.

## Cloud speech (recognition + voice)
- `RT_ASR=cloudflare`: Deepgram Nova-3 (Hindi/English, 8 s timeout, one retry) with Whisper large-v3-turbo as fallback. Whole-utterance only, no partials.
  Measured (cloud container, warm connection): ~350 ms for a 4.6 s utterance. Nova-3 heard "leave balance" correctly; Whisper-turbo heard "lead balance".
  Nova-3 `language=multi` also mis-heard it where `en-IN` did not: pick `hi` vs `multi` with real Hindi audio (`CF_ASR_LANGUAGE`).
- `RT_TTS=azure`: Azure neural voice (`hi-IN-SwaraNeural` for Hindi/Hinglish after the existing Hinglish-to-Devanagari normaliser, `en-IN-NeerjaNeural` for English),
  24 kHz PCM, 6 s timeout, one retry, phrase cache, optional local fallback voice, characters counted per UTC month (warn at 80% of the 0.5M free tier).
  **Cloudflare has no Hindi voice** (MeloTTS is deprecated since 2026-11-20; Aura is English/Spanish only), hence Azure.
- Stats: `GET /health` under `realtime.speech`. Neither the Azure key nor the Cloudflare token is logged or returned.
- Status: unit-tested with mocked network; Cloudflare recognition exercised live on English audio only. **Azure and Hindi recognition are not yet tested live.**

## Hosting the AI service on Cloudflare (instead of a laptop / Docker host)
`ai-service/cloudflare/` is a Worker + Cloudflare Containers setup that runs the live-call engine from `ai-service/Dockerfile.cloud` (slim image, no local models). See `ai-service/cloudflare/README.md`. Status: config type-checks and bundles; the service boots locally with the cloud backends; the container image was not built or deployed and no call has gone through the Worker yet.

## Turn on
1. Create an API token with Account > Workers AI permission; put id + token in `/etc/medoro-ai.env` (see `ai-service/deploy/medoro-ai.env.example`).
2. `RT_BRAIN=cloudflare`, restart the AI service. `python scripts/bench_cloudflare.py -n 10` on that host to see your own latency.

## Before production (not done)
- Real calls (browser live-call and the SIP/phone path if used) with real Hinglish speakers; judge answer quality, not just latency. ASR and TTS still run on your host.
- Tune/choose the model on real transcripts; the 8B is adequate for chit-chat, weak for policy facts: keep factual answers on rules/tools.
- Run a day of real traffic and compare neurons/day to the budget; decide on Workers Paid.
- **Rotate the API token that was pasted into a chat during setup.**
