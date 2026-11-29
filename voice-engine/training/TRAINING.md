# Adapting the conversational model

**Status, stated plainly: no model has been fine-tuned in this repository.** What exists is the dataset engine, the SFT data
format, a LoRA/QLoRA trainer, GGUF export, and a held-out evaluator. The deployed assistant today is the rule-based
NLU + dialogue policy (which handles every HRMS action) with an *optional* local LLM path (`RT_BRAIN=ollama`) that uses a
pretrained Qwen2.5-1.5B-Instruct as-is until an adapted build exists.

## Candidate and why
Qwen2.5-1.5B-Instruct (Apache-2.0), GGUF Q4_K_M ≈ 1.0 GB, ~1.5–2.5 GB resident with a 2k context: fits an 8 GB CPU box next to
Faster-Whisper-base-int8 (~0.4 GB) and Kokoro-82M (~1.3 GB measured by the existing service). Alternatives to benchmark on the
target machine before choosing (not benchmarked here): Qwen2.5-0.5B-Instruct (faster, weaker Hindi), Gemma-2-2B-it, Llama-3.2-1B/3B-Instruct.
Pick by `eval_llm.py` score *and* time-to-first-token on the real machine.

## What the dataset teaches (and does not)
Teaches: Hinglish / Hindi / Roman-Hindi / Indian-English phrasing, short spoken replies, follow-ups from context, repair, interruption,
language switching, when to ask vs. call a tool, tool-call JSON, confirmation before changes, refusal of other people's data,
AI disclosure. Does **not** contain HRMS values (replies use `{{field}}`), so the model cannot memorise anyone's data.
It is synthetic and template-composed (see AUDIT_REPORT): train on it for *behaviour*, and mix in consented real conversations when you have them
(`data_engine ingest`, same validation and de-duplication).

## Hardware
| Stage | Minimum realistic |
|---|---|
| QLoRA, 1.5B, 100–200k examples, 1 epoch | one 16–24 GB GPU (e.g. T4/L4/3090), roughly 6–20 h; free Colab/Kaggle T4 sessions are too short for a full pass, use `--max-train 20000` |
| LoRA on CPU | only for smoke tests (`--max-train 200`); a full run is impractical on the 8 GB AMD target |
| Export + Q4_K_M | any CPU, ~10 min, 8 GB RAM |

## Run
```bash
python -m data_engine.cli export-sft --out data/medoro-voice --version v1 --dest /tmp/sft_preview.jsonl --max 50   # inspect the format
python -m training.train_lora --data data/medoro-voice/v1 --out runs/qwen15-lora-v1 --qlora --max-train 200000
./training/export_gguf.sh runs/qwen15-lora-v1 /path/to/llama.cpp && (cd runs/qwen15-lora-v1 && ollama create medoro-voice -f Modelfile)
python -m training.eval_llm --data data/medoro-voice/v1 --model qwen2.5:1.5b-instruct --limit 500 --out base.json   # baseline first
python -m training.eval_llm --data data/medoro-voice/v1 --model medoro-voice --limit 500 --out tuned.json
```
Only publish "fine-tuned on N examples" after `run.json` exists, `train_log.jsonl` shows validation loss falling, and `tuned.json` beats `base.json`.
