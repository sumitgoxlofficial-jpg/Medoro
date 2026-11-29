# Production readiness: Medoro Indian voice AI (status as of this branch)

## One-line summary
A working, tested **hands-free live-call engine with real barge-in**, integrated into the existing HRMS, plus a **665,600-dialogue validated synthetic dataset**
(not 1,000,000), a held-out evaluation, and ready-to-run training and voice-evaluation pipelines. **No model has been fine-tuned and no voice has been
trained.** Real-model speed and quality on the 8 GB AMD target are **not measured**.

## Claims checklist
| Claim in the brief | Status | Evidence |
|---|---|---|
| 1,000,000+ validated dialogues | **NOT met: 665,600 train (66.6%)** + 8,618 eval | `DATASET_AUDIT_v2.md`, `dataset_manifest_v2.json`. regional and asr_robustness now reach their full 20,000; the other seven categories stalled when their template grammar was exhausted (hinglish 258k/350k, hindi 135k/200k, indian_english 108k/200k, roman_hindi 83k/100k, followup 16k/50k, interruption_repair 13k/30k, workplace_hr 12k/30k). Caps were not loosened to inflate the count. |
| Dataset is natural human-like conversation | **No.** Synthetic, hand-authored templates (≈ 780 base templates with inline variation) composed by behaviour flows | audit report §7; no native-speaker review done (`review-export` is ready) |
| Quality scoring discriminates | **Weakly.** Mean 0.999: the soft score saturates; the hard rules and the duplicate/template caps do the filtering (8.3M candidates → 666k) | audit report §4–5 |
| Separate eval set, never trained on | Yes, 8,618 dialogues whose opening template paths never appear in train; stratified | `pipeline.py`, test `test_pipeline_end_to_end…` |
| LLM adapted to Indian conversations | **No.** Pipeline only (SFT format, LoRA/QLoRA, GGUF, eval) | `training/TRAINING.md`; nothing was run |
| TTS voice trained/adapted | **No.** Pretrained Kokoro `hf_alpha`/`hf_beta` in use; tooling for eval and consented-data prep exists | `tts_adaptation/README.md`, `FINETUNE.md` |
| Speech normalisation (₹, times, dates, acronyms, HRMS terms) | Yes (pre-existing engine, 796-term dictionary, override file) + regression tests on the brief's examples | `ai-service/tests/test_normalizer_brief.py` |
| Continuous listening, VAD, streaming ASR, true barge-in, WebSocket, generation ids, cancellation | Built and tested with test doubles for the models | `ai-service/tests/test_realtime.py`, `docs/REALTIME.md` |
| Streaming TTS | Sentence-level streaming built; Kokoro latency unmeasured | `tts_stream.py` |
| Conversational memory (bounded, no audio kept) | Yes | `memory.py` |
| Follow-ups, repair, topic change, language switch, silence, ending | Yes in the policy; measured on held-out dialogues below | `POLICY_EVAL.md` |
| HRMS tools, authorised, confirmation for consequential actions, no SQL, no service-role | Yes: 14 schema-checked tools on the signed-in employee; 4 writes only after a yes, enforced in code | `src/staff/hrms/voice`, unit tests, session tests |
| Call-style frontend (mobile, accessibility, reconnect, errors) | Built; typechecked and linted; **not exercised in a real browser** | `_ui/voice-live.tsx` |
| Runs on Windows/AMD/8 GB CPU | **Not benchmarked.** Resource plan from existing service measurements only | below |
| Offline/local, no paid API | Yes: Faster-Whisper, Kokoro, optional Ollama, all local | design |

## Measured here (this sandbox: 4-core x86, 16 GB, no GPU, no model downloads possible)
* **Dataset run (v2)**: 8.3M candidates generated in ~50 min on 3 workers; 665,600 validated. Rejections: template repeats 6.53M, exact duplicates 598k, near-duplicates 87k, rule/score rejects 260k.
  What changed from v1 (573,200): ~100 new genuinely different employee phrasings and assistant variants (`grammar_extra.py`), and regional-marker / ASR-damage mode now counts as part of what makes a dialogue distinct (the wording really differs; exact and near-duplicate checks still apply to the text).
* **Held-out policy evaluation** (2,155 eval dialogues, even stride over all 9 categories, `POLICY_EVAL.md`): intent accuracy **96.2%**, tool-call (name+arguments) accuracy **97.5%**,
  follow-up 99.9%, repair 90.1%, slot answers 88.5%, confirmation turns 94.0%, **0 writes without confirmation**, language switch 31/31.
  By language: Indian English 99.1%, Hindi 98.8%, Roman Hindi 99.7%, Hinglish 95.9%. Weakest: **asr_robustness 61.4%** (deliberately damaged transcripts), Hinglish phrasings the rules have not seen.
  Caveat: eval shares the synthetic grammar with training; it measures unseen template paths, not real speakers or real ASR errors.
  This eval found and fixed real bugs: "okay, thanks" could be read as a yes to a pending action; a bare "haan" to a reason question was lost; a leave type word ("sick") was read as a reason; correction offers weren't tracked; confirmations could speak internal date symbols; "bhai how" matched the identity rule.
* **Software overhead only** (`eval/bench_realtime.py`, fake ASR/TTS): NLU parse median ≈ 0.18 ms; turn overhead < 2 ms; interrupt-cancel < 0.1 ms; RSS 43→46 MB over 200 turns. These exclude every model.
* **Tests**: ai-service 97 pass; voice-engine 14 pass; `src` unit tests 723 pass; `tsc` and eslint clean.

## Measured with REAL models (this sandbox; see `E2E_REAL_MODELS.md`)
English live call end to end (Silero VAD + Whisper + NLU + tools + Kokoro): **40/40 exact tool calls, 0.95 s median from speech end to first reply audio**, ~2 GB. Hindi/Hinglish through
sherpa-onnx Whisper: **20-40% only**, because that build drops characters from Hindi output (root cause isolated). Use `RT_ASR=faster` (faster-whisper) for Hindi on a PC with Hugging Face access: not yet measured.
Caller was a clean synthetic voice: upper bound for real speakers.

## NOT measured (needs the target machine and models)
Whisper (faster-whisper) accuracy on real Hindi/Hinglish/noise/phone audio (WER/CER), interruption latency with real audio, Kokoro
naturalness/pronunciation (MOS), echo on speakers, CPU/RAM under a live call, Ollama model quality and first-token time, browser behaviour on phones.
Existing measurements for the stack (from `docs/ai-hr-assistant/TEST-REPORT.md`): Kokoro ≈ 1.1–1.3 GB resident (peaks ~2.7 GB). Plan for **one live call at a time** on 8 GB
(Whisper-base int8 ≈ 0.4 GB + Kokoro + the service; add ~1.5–2.5 GB if the local LLM is enabled), and do not promise human-level latency until `eval_tts.py` and a
live benchmark say so.

## Before real employees use it
1. On the target PC: run `scripts/voice/realtime-start.ps1`, then `tts_adaptation/eval_tts.py --asr base`, and a live call; record numbers in `reports/`.
2. Native-speaker review of ≥ 300 dialogues (`review-export`/`review-import`) and of voice naturalness (`eval_tts.py` listening sheet → `mos.py`, ≥ 5 listeners).
3. Add consented real conversations through `ingest` (the synthetic set cannot reach 1M distinct conversations; this is the realistic way past 573k).
4. Only then run `training/train_lora.py` on a GPU and publish a "fine-tuned" claim, and only if `eval_llm.py` shows it beats the base model.
5. Real-browser test on a phone and a laptop (mic permission, headset vs speakers: echo cancellation, reconnect).
6. Privacy review: no audio is stored by this code; transcripts live only in the session's memory; HR data is the signed-in employee's own; consent switch respected. Confirm your DPDP position for voice processing.

## Known limitations
* The NLU is rule-based: unusual phrasings fall to "samajh nahi aaya" (or the optional local LLM, untested against a real model).
* Dates are symbolic ("kal" = tomorrow, or yesterday for attendance); numbers/dates spoken back come from HRMS tool results only.
* Recruitment, team approvals and other people's data are intentionally out of scope for voice: the assistant redirects honestly.
* Tickets are single-process (in-memory replay protection): run one uvicorn worker (the shipped Dockerfile does).
