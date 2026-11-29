"""Exports the assistant's phrase bank from the dataset grammar into ai-service/app/realtime/data/phrases.json.

The runtime speaks with the same acts and wording the model was trained on, so what the dataset teaches and what the
product says cannot drift apart. Run after editing data_engine/grammar.py:  python voice-engine/scripts/export_phrases.py
"""
import json
import pathlib
import sys

root = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(root / "voice-engine"))
from data_engine import flows, grammar  # noqa: E402

out = {
    "assist": grammar.ASSIST,
    "simple_explain": grammar.SIMPLE_EXPLAIN,
    "redirect": flows.REDIRECT,
    "recruit_reply": flows.RECRUIT_REPLY,
}
dest = root / "ai-service" / "app" / "realtime" / "data" / "phrases.json"
dest.write_text(json.dumps(out, ensure_ascii=False, indent=1), "utf-8")
print(f"wrote {dest} ({len(grammar.ASSIST)} acts)")

sys.path.insert(0, str(root / "voice-engine"))
from training.prepare_sft import system_prompt  # noqa: E402

(root / "ai-service" / "app" / "realtime" / "data" / "system_prompt.txt").write_text(system_prompt(), "utf-8")
print("wrote system_prompt.txt")
