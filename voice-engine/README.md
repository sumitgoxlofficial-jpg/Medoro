# Medoro voice engine

Medoro's own Indian Hindi / Hinglish / Roman-Hindi / Indian-English conversational voice stack, integrated into the existing HRMS
(Naina's chat and calls keep working; this adds a hands-free **live call** beside them).

| Part | Where | Status |
|---|---|---|
| Dialogue data engine (generate → validate → score → de-duplicate → version) | `voice-engine/data_engine` | built, tested, **run: see reports/** |
| Held-out evaluation of the conversation brain | `voice-engine/eval/eval_policy.py` | built, run |
| LLM adaptation pipeline (SFT, LoRA/QLoRA, GGUF export, model eval) | `voice-engine/training` | built; **not run, no model trained** |
| Voice evaluation + adaptation tooling (RTF, round-trip intelligibility, MOS, consented-data prep) | `voice-engine/tts_adaptation` | built; **no voice trained**; pretrained Kokoro voice in use |
| Speech normaliser + 796-term pronunciation dictionary | `ai-service/app/speech` (pre-existing, extended tests) | in use |
| Realtime engine (WebSocket, VAD, streaming ASR, barge-in, memory, tools, optional local LLM) | `ai-service/app/realtime` | built, 97 tests; models not run here |
| HRMS tool gateway + session tickets + live-call UI | `src/staff/hrms/voice`, `src/app/staff/hrms/voice`, `_ui/voice-live.tsx` | built, type-checked, linted, unit-tested |

Read first: `reports/PRODUCTION_READINESS.md` (what is real, what is not). Protocol: `docs/REALTIME.md`. Training: `training/TRAINING.md`. Voice: `tts_adaptation/README.md`.

## Commands
```bash
cd voice-engine
python -m data_engine.cli run     --out data/medoro-voice --version v1 --batch 5000 --workers 4   # resumable; --scale 0.01 for a smoke run
python -m data_engine.cli status  --out data/medoro-voice --version v1 [--watch 10]                # progress table
python -m data_engine.cli report  --out data/medoro-voice --version v1                             # AUDIT_REPORT.md
python -m data_engine.cli sample  --out data/medoro-voice --version v1 -n 5 --category followup
python -m data_engine.cli review-export --out data/medoro-voice --version v1 -n 300                # human review sheet
python -m data_engine.cli ingest  --out data/medoro-voice --version v1 --file consented.jsonl      # real data, same gates
python eval/eval_policy.py --data data/medoro-voice/v1 --out reports/POLICY_EVAL.md
python eval/bench_realtime.py                                                                       # software overhead only
python scripts/export_phrases.py                                                                    # after editing grammar.py
python -m pytest tests                                                                              # (needs numpy, pyyaml)
cd ../ai-service && python -m pytest                                                                # realtime + speech tests
```
Python for the engine needs only the standard library, numpy and pyyaml. The realtime service needs `ai-service/requirements.txt`.

## Enabling live voice in an HRMS deployment
1. AI host: `ai-service` full image (Faster-Whisper + Kokoro), `MEDORO_AI_TOKEN` set, nginx `/realtime` block from `ai-service/deploy/nginx-medoro-ai.conf`
   (WebSocket upgrade). Windows PC: `scripts/voice/realtime-start.ps1`.
2. App: `AI_HR_SERVICE_URL`, `AI_HR_SERVICE_TOKEN` (already used for Naina), and `AI_HR_PUBLIC_WS_URL=wss://<ai host>/realtime`.
3. Employees: Chats → Naina → **🎙️ Live**. Employees who turned AI conversations off get a clear refusal.

## Real-model quick start (torch-free)
```bash
cd ai-service && pip install -r requirements-onnx.txt && python scripts/fetch_onnx_models.py --dir models
RT_BACKEND=onnx RT_MODEL_DIR=models RT_ASR=faster MEDORO_AI_TOKEN=... uvicorn app.main:app --port 8090      # Hindi: faster-whisper ASR (pip install faster-whisper)
python ../voice-engine/eval/e2e_real.py --models models --data ../data/medoro-voice/v2 --per-profile 20      # measure on YOUR machine
```
`RT_ASR=sherpa` (default with onnx) is English-only quality: see `reports/E2E_REAL_MODELS.md`.
