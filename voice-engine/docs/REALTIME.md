# Realtime voice: architecture and wire protocol

```
 mic ─► AudioWorklet ─► 16 kHz PCM16 ─► WebSocket /realtime ─► VAD+endpointer ─► streaming ASR (partials, final)
                                                                              │
 speaker ◄─ sentence PCM16 24 kHz ◄─ TTS (normaliser → Kokoro) ◄─ sentences ◄─ policy (NLU → dialogue manager [→ local LLM])
        ▲                                                                        │ tool_request
        └──────────── clear_audio / generation ids ◄── barge-in                  ▼
                                                browser ─► POST /staff/hrms/voice/tool (employee's own cookie) ─► HRMS functions
```

* **Identity**: the HRMS signs a 60 s single-use ticket (`/staff/hrms/voice/session`, requires the signed-in employee and AI consent). The AI host
  learns an opaque subject and a first name only. It never holds HRMS credentials and cannot run SQL; a tool request is checked against
  `schema/tools.json` (unknown tool/argument, employee id, SQL-looking argument, bad enum/date are refused) and then run **by the browser with the
  employee's session**, so the employee is whoever is logged in.
* **Writes** (apply/cancel leave, attendance correction, HR ticket) run only after the assistant asked a confirmation question about exactly that
  action and the employee said yes; this is enforced in code (`policy.py` + `session._IO.tool`), not by the model.
* **Barge-in** (session.py): speech detected while the assistant speaks or thinks (server VAD ≥ `RT_BARGE_IN_MS`, or the browser's own hint) →
  generation id +1, reply task cancelled, `clear_audio(gen)` sent, memory keeps only what was actually heard (marked cut off), the new utterance is
  answered with the topic preserved. The browser drops frames whose generation is below the last `clear_audio`, and stops playback locally the
  moment it hears you, before the server round-trip.
* **Memory** (memory.py): current topic, half-filled request, pending confirmation, last answer, last tool results of this session, 8 turns + a
  240-character summary. Nothing persisted; no audio stored anywhere.
* **Brains**: `rules` (default, deterministic, all HRMS actions) and optional `ollama` for open-ended replies (llm.py: read-only tools, no
  invented digits, no links, cancelled by barge-in). If the model is down, the rules answer.

## Messages
Client → server (JSON text unless noted):
| type | fields |
|---|---|
| `hello` | `ticket` (first message, required) |
| *(binary)* | PCM16LE mono 16 kHz, any length (the server frames it in 512 samples) |
| `text` | `text` (typed input, treated like a spoken turn) |
| `barge_in` | `played_ms`, `gen` (the browser heard you and already stopped playback) |
| `playback` | `state:"ended"`, `gen` |
| `tool_result` | `id`, `ok`, `data` or `error` |
| `ping`, `end` | |

Server → client:
| type | fields |
|---|---|
| `ready` | `session`, `sample_rate_in/out`, `gen`, `vad` |
| `state` | `listening` \| `hearing` \| `thinking` \| `speaking` \| `interrupted`, `gen` |
| `vad` | `speaking` |
| `transcript` | `partial`, `text` (+ `intent`, `act` on final) |
| `assistant_text` | `gen`, `text` (one sentence, sent when its audio starts) |
| *(binary)* | 12-byte header `"MAUD"`, gen u32, seq u16, flags u16 (bit0 = first chunk of a sentence), then PCM16LE 24 kHz, 200 ms per frame |
| `clear_audio` | `gen` (drop anything older), `source` |
| `tool_request` | `id`, `name`, `args`, `gen` |
| `metrics` | `asr_final_ms`, `first_text_ms`, `speech_end_to_first_audio_ms` |
| `error`, `notice`, `end`, `pong` | |

Close codes: 4401 bad/expired/replayed ticket, 4429 server busy.

## Limits
`RT_MAX_SESSIONS` (2), `RT_MAX_SESSION_S` (1800), `RT_IDLE_CLOSE_S` (300), one silence check-in after `RT_SILENCE_CHECKIN_S` (25 s), never an immediate hang-up.
Models are shared by all sessions behind locks (one Whisper decode, one synthesis at a time), so a second concurrent caller waits; on the 8 GB CPU target treat live voice as **one call at a time**.

## What is and is not verified
Verified by tests in this repo (no model needed): ticket auth/replay/expiry, session limit, continuous endpointing on real PCM, tool request/response
round-trip, filling replies only from tool results, follow-ups, confirmation gating (no write without yes; "no" never writes), refusal of other people's data,
barge-in (clear_audio, no stale audio after it, new request answered), client barge-in hint, silence check-in, local-LLM guardrails.
**Not verified here** (needs the target machine and its models): Faster-Whisper accuracy/latency on Hinglish, Kokoro pronunciation/latency, Silero VAD,
echo behaviour on real speakers/headsets, the Ollama model, the browser UI on real devices.

## Audit fixes (2026-11-29)
Found by reading the session code and reproducing each with a test (`ai-service/tests/test_realtime.py`, last five tests):
1. **Stuck in `interrupted`**: a cough or noise that barged in, then produced no words, left the state at `interrupted` for good (the UI never returned to "Listening"). Now `Session._back_to_listening()` resets it.
2. **Silent call after a browser-side barge-in**: the browser raises its audio gate to `gen+1` when it hears you; if the server's playback estimate had just run out it did not move to `gen+1`, so every later reply was dropped as stale. The server now always advances the generation on a client `barge_in` and answers with `clear_audio`.
3. **The local LLM did not stream**: `LocalLLM` waited for the whole reply before speaking. It now speaks each sentence as it is produced (a sentence is held until the next one starts, so "Dekhti hoon. <tool_call>" is still recognised as a tool round). Every guard (no invented digits, no links, no unfilled `{{field}}`) now runs per sentence; a failing later sentence stops speech without a second, rule-based answer on top, and cancelling closes the Ollama HTTP stream.
4. **Microphone loss**: unplugging a headset or losing the device now shows an error with "Try again" instead of a silent "Listening"; the error text distinguishes permission denied from no device.

Still **not** measured here (Hugging Face and ollama.com are unreachable from this sandbox): faster-whisper on real Hindi/Hinglish, Kokoro pronunciation, the Ollama model's quality and first-token time, and any run on the 8 GB target PC. See PRODUCTION_READINESS.md "Before real employees use it".
