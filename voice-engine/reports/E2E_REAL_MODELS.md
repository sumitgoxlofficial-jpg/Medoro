# Live call with REAL models: measured results

Setup: this sandbox (4-core x86, no GPU), models from GitHub release assets (Hugging Face is blocked here): Silero VAD (ONNX),
Whisper base+small int8 (sherpa-onnx), Kokoro-82M v1.0 ONNX with espeak-ng Hindi phonemes (`ai-service/app/realtime/backends`).
Test (`voice-engine/eval/e2e_real.py`): a **synthetic caller** (Kokoro, different voice) speaks held-out employee utterances into the real
session as 16 kHz frames; we check the tool call the assistant asks for and time the reply. A clean synthetic voice is **easier than real
accented speech on a phone line**, so these are upper bounds.

| | n | exact tool call | speech end → first reply audio (median / p90) | ASR final (median) |
|---|---|---|---|---|
| **Indian English** | 40 | **100%** | **0.95 s / 1.01 s** | 0.35 s |
| Hindi (Devanagari) | 15 | 33% | 3.3 s / 4.2 s | 2.5 s |
| Hinglish | 15 | 40% | 2.9 s / 4.0 s | 2.1 s |
| Roman Hindi | 15 | 20% | 3.0 s / 3.3 s | 2.3 s |

Peak memory 2.0–2.5 GB for the whole test process (it holds a second Kokoro for the caller). Add the endpointer's 0.65 s silence wait to the latencies.
Real, working: Silero VAD (speech 0.68 of frames vs 0.0 for silence/noise, and it rejects loud white noise that fools the energy VAD),
streaming endpointing, language routing, NLU, tool request/response, sentence-streamed Kokoro replies in English, Hindi and Hinglish (RTF ≈ 0.35).

## Why Hindi/Hinglish are low, and what is NOT fixed
Root cause (isolated by experiment): **sherpa-onnx 2.0.3's Whisper loses characters when it merges Hindi byte-level tokens** (text such as
"इस महीने का नेट पे कितना था" with the rest of the sentence and characters from the middle missing; asking for its `tokens` raises a UTF-8 error). Not a length limit
(a 205-character English sentence decodes completely), not the endpointer (one clean 3.4 s utterance), not fixed by chunking at pauses. Whisper-small is also
only moderately accurate on Hindi even when intact. I could not test a different Hindi recognizer here (faster-whisper/IndicConformer weights are on Hugging Face, blocked).

**Therefore: do not ship Hindi/Hinglish on the sherpa ASR.** On your PC (Hugging Face reachable) use `RT_ASR=faster` (faster-whisper small/medium, already in the
service, with a Hinglish prompt) together with the ONNX Kokoro voice and Silero VAD, then re-run `e2e_real.py` and `tts_adaptation/eval_tts.py --asr small`. Expect the
Hindi numbers to move a lot; I have not measured that combination.
