# Voice: evaluation and (optional) adaptation

**Status, stated plainly.** Training the language model on 1M conversations does not train a voice, and no voice has been trained
here. Naina/Medoro AI speaks with **Kokoro-82M's pretrained Hindi female voice (`hf_alpha`/`hf_beta`, Apache-2.0)**, run by the
existing `ai-service`, with a Hinglish text normaliser (`ai-service/app/speech`, 796-term dictionary + override file) in front of it.
Nothing in this folder has produced a fine-tuned voice; it is the tooling to evaluate candidates honestly and to adapt one when
consented audio exists.

## What is here
| File | Purpose |
|---|---|
| `eval_tts.py` | Objective evaluation of a TTS endpoint on a fixed Hindi / Hinglish / Indian-English test set: real-time factor, time to first audio, and **round-trip intelligibility** (synthesise → Faster-Whisper → CER/WER vs the text). Also writes a blind listening sheet for MOS (naturalness, accent, rhythm, prosody, pacing). |
| `mos.py` | Aggregates the listening sheet (mean, 95% CI, by language/system). The only real measure of "natural". |
| `test_set.json` | 50 evaluation sentences (Hindi, Hinglish, English, numbers/dates/acronyms/HRMS terms) |
| `inventory.py` + `speech_inventory.yaml` | The speech-data inventory (source, licence, consent basis, hours, speakers, language, accent, quality, transcript quality, restrictions); refuses entries without a licence or consent basis |
| `prep_speech.py` | Validates a consented recording folder (wav + transcript), measures duration/clipping/loudness/silence, normalises transcripts, writes an LJSpeech-style `metadata.csv` and a quality report |
| `FINETUNE.md` | Which engines can be adapted, with how much audio, and what has *not* been tried |

## Candidate comparison (to be filled by running `eval_tts.py` on the target machine)
Do not trust a table that was not measured on your machine. Candidates to run: Kokoro-82M `hf_alpha`, `hf_beta` (current), Piper Hindi voices
(check each voice's licence: some are non-commercial), Meta MMS-TTS-hin (CC-BY-NC: not for commercial use), and, if a GPU is acceptable
for serving, AI4Bharat Indic Parler-TTS / IndicF5. Record results in `RESULTS.md` with the date, CPU and the exact command.
