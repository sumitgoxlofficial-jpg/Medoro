# Naina's voice: how it is set up (Render + Azure + Cloudflare Workers AI)

Naina's live voice call runs as a small separate service, so the Medoro app (Vercel) does not need a PC or a Linux server to be on.

```
Browser (HRMS call screen)  ──wss──▶  medoro-ai on Render  ──▶  Cloudflare Workers AI (language model + speech recognition)
        ▲                                   │                └▶  Azure Speech (the voice, hi-IN-SwaraNeural / en-IN-NeerjaNeural)
        └── the Medoro app (Vercel) only hands out a short-lived call ticket; it never carries the audio
```

## The pieces
| Piece | Where | What it does |
|---|---|---|
| Medoro app | Vercel project `medoro` | Signs the employee in, issues a call ticket, runs HRMS tools for her |
| Naina service | Render web service `medoro-ai` (`render.yaml`, built from `ai-service/Dockerfile.cloud`) | The live-call engine: listens, understands, decides, speaks |
| Language model + recognition | Cloudflare Workers AI | Needs only an API token with **Workers AI** access (works on the Free plan) |
| Voice | Azure Speech, resource `goxl-speech-centralindia` (F0 free tier, about 0.5M characters a month) | Turns her replies into speech |

Cloudflare Containers (`ai-service/cloudflare/`, `.github/workflows/deploy-ai-cloudflare.yml`) is an alternative host that needs the Workers **Paid** plan. It is not used now.

## Settings
**Vercel, project `medoro`, Production** (the app finds the service through these):
`AI_HR_SERVICE_URL` (the Render https address), `AI_HR_PUBLIC_WS_URL` (the same host, `wss://…/realtime`), `AI_HR_SERVICE_TOKEN` (must equal `MEDORO_AI_TOKEN` on Render).

**Render, service `medoro-ai`, Environment:**
| Name | Value |
|---|---|
| `CLOUDFLARE_ACCOUNT_ID` | the account id (not secret) |
| `CLOUDFLARE_API_TOKEN` | token with Workers AI access |
| `AZURE_SPEECH_KEY` | key 1 of the Speech resource (secret) |
| `AZURE_SPEECH_REGION` | `centralindia` |
| `MEDORO_AI_TOKEN` | long random string shared with the app (secret) |

Optional tuning (all have defaults): `AZURE_TTS_RATE` (default `-4%`), `AZURE_TTS_PAUSE_SENTENCE_MS` (260), `AZURE_TTS_PAUSE_COMMA_MS` (100; 0 turns a pause off), `AZURE_TTS_VOICE_HI`, `AZURE_TTS_VOICE_EN`, `RT_OPEN_HELLO` (1: she says hello first when the call connects; 0: she waits).

Never put a key in Git, in `render.yaml`, or in the browser. Secrets live only in Render and Vercel.

## Deploying
- App changes: merge to `main`; Vercel builds production.
- Service changes (voice, live-call wording): merge to `main`, then **Manual Deploy → Deploy latest commit** on `medoro-ai` in Render (auto-deploy is off on purpose).
- Check it: `curl -H "Authorization: Bearer <MEDORO_AI_TOKEN>" https://<service>/health`. Look for `realtime.speech.tts.engine: azure`, `configured: true`. After a call, `chars_this_month` goes above 0. The top-level `ok: false` is expected here: it reflects the local voice and local Whisper that this slim image turns off.

## Rotating keys
Azure key: Azure portal → the Speech resource → Keys and Endpoint → Regenerate, then update `AZURE_SPEECH_KEY` in Render. Shared token: set a new value for `MEDORO_AI_TOKEN` in Render **and** `AI_HR_SERVICE_TOKEN` in Vercel, then redeploy both.

## Limits to know
- The free Render service sleeps after about 15 minutes without traffic; the next call waits up to a minute. A paid instance removes this.
- Azure free tier: about 500,000 characters a month; `/health` shows `free_used_pct`. The service warns at 80%.
- Workers AI has a daily free allowance; `/health` shows `neurons_used_pct`.

## How Naina talks (product rules)
- She always says plainly that she is an AI assistant, in her first sentence, and she answers "are you human?" honestly.
- One question at a time. No phrasing repeats within a call.
- Openings are built per person and per day: a greeting for the hour × who she is × the reason × one timing question (300 per language; `src/staff/hrms/ai-hr/phrases.ts`, `engine.seedFor`). Reasons and questions have three phrasings each, picked from a per-person starting point.
- In the live call she says a short hello when it connects (`open_call_*` in `ai-service/app/realtime/data/phrases.json`) and answers how people feel (stress, sadness, tiredness, anger, happiness: `feeling_*`) like a person, without treating it as an HR request.
- Tests: `npx vitest run src/staff/hrms/ai-hr` and, in `ai-service`, `python -m pytest tests`.
