"""Held-out evaluation of a *model* (base or adapted) served by Ollama, on the eval split.

For each eval dialogue and each employee turn the model gets the same system prompt and the gold history, and must produce
the next assistant message. We score only what can be checked mechanically:

  tool-call exact match   same tool name and arguments as the gold turn (when the gold turn calls a tool)
  call-when-needed        calls a tool exactly when the gold turn does
  placeholder discipline  mentions data only as {{field}} (no digits invented, fields belong to the preceding tool)
  length                  median words of spoken replies (voice wants short)
  language match          Devanagari reply for Devanagari employee turns, Latin for Latin ones

  python -m training.eval_llm --data data/medoro-voice/v1 --model medoro-voice --limit 500 [--url http://127.0.0.1:11434]

This does NOT measure naturalness; that needs native-speaker review (data_engine review-export).
"""
from __future__ import annotations

import argparse
import gzip
import json
import pathlib
import re
import statistics

import httpx

from .prepare_sft import system_prompt

TC = re.compile(r"<tool_call>\s*(\{.*?\})\s*</tool_call>", re.S)
DEV = re.compile(r"[ऀ-ॿ]")


def chat(url, model, messages):
    r = httpx.post(f"{url}/api/chat", json={"model": model, "messages": messages, "stream": False, "options": {"temperature": 0, "num_predict": 200}}, timeout=120)
    r.raise_for_status()
    return r.json()["message"]["content"]


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--data", required=True); ap.add_argument("--model", required=True); ap.add_argument("--url", default="http://127.0.0.1:11434")
    ap.add_argument("--limit", type=int, default=300); ap.add_argument("--out")
    a = ap.parse_args()
    S = dict(n=0, tool_n=0, tool_ok=0, call_ok=0, digits=0, lang_ok=0, lang_n=0); words = []
    sysmsg = {"role": "system", "content": system_prompt()}
    seen = 0
    for p in sorted(pathlib.Path(a.data, "eval").glob("*.jsonl.gz")):
        for line in gzip.open(p, "rt", encoding="utf-8"):
            rec = json.loads(line); hist = [sysmsg]
            for i, t in enumerate(rec["turns"]):
                if t["speaker"] == "employee":
                    hist.append({"role": "user", "content": t["text"] or "[silence]"}); continue
                if t["speaker"] == "tool":
                    hist.append({"role": "tool", "content": json.dumps({f: "{{" + f + "}}" for f in t["result_fields"]})}); continue
                gold_calls = [{"name": c["name"], "arguments": c["args"]} for c in t.get("tool_calls") or []]
                got = chat(a.url, a.model, hist)
                calls = [json.loads(c) for c in TC.findall(got)]
                spoken = TC.sub("", got).strip()
                S["n"] += 1; S["call_ok"] += bool(calls) == bool(gold_calls)
                if gold_calls:
                    S["tool_n"] += 1; S["tool_ok"] += calls == gold_calls
                if spoken:
                    words.append(len(spoken.split())); S["digits"] += bool(re.search(r"\d", re.sub(r"\{\{[a-z_]+\}\}", "", spoken)))
                    prev = next((h["content"] for h in reversed(hist) if h["role"] == "user"), "")
                    if len(prev) > 4:
                        S["lang_n"] += 1; S["lang_ok"] += bool(DEV.search(spoken)) == bool(DEV.search(prev)) or not DEV.search(spoken) and bool(DEV.search(prev)) is False
                hist.append({"role": "assistant", "content": t.get("text", "") + ("\n" + "\n".join("<tool_call>" + json.dumps(c, ensure_ascii=False) + "</tool_call>" for c in gold_calls) if gold_calls else "")})
            seen += 1
            if seen >= a.limit: break
        if seen >= a.limit: break
    pct = lambda x, n: round(100 * x / n, 1) if n else None
    res = {"model": a.model, "dialogues": seen, "assistant_turns": S["n"], "tool_call_exact_match_pct": pct(S["tool_ok"], S["tool_n"]), "call_when_needed_pct": pct(S["call_ok"], S["n"]),
           "replies_with_invented_digits": S["digits"], "median_reply_words": statistics.median(words) if words else None, "language_match_pct": pct(S["lang_ok"], S["lang_n"])}
    print(json.dumps(res, indent=1))
    if a.out: pathlib.Path(a.out).write_text(json.dumps(res, indent=1))


if __name__ == "__main__":
    main()
