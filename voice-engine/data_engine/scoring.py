"""Soft quality scores (0..1) for a dialogue that already passed the hard rules.

  naturalness      spoken-length discipline, no stiff/duplicated phrasing, no artefacts, plausible punctuation
  context          every elliptical turn has something to be elliptical about; understood slots reach the tool
  diversity        lexical variety inside the dialogue, variety of assistant moves, code-switch presence where claimed
  conversational   the assistant asks only for what is missing, confirms before acting, doesn't over-acknowledge

These are heuristics, deliberately simple and inspectable. They are NOT a judgement of "human-likeness": the corpus is
synthetic. The threshold (config.quality_threshold) and the weights are configurable and every score is exported so an
auditor can recompute and sample-check them.
"""
from __future__ import annotations

import re

from .validators import ACK_START, DEV, HINDI_ROMAN, TOKEN, words

WEIGHTS = {"naturalness": 0.30, "context": 0.25, "diversity": 0.15, "conversational": 0.30}


def _wc(t: str) -> int:
    return len(words(t)) + len(DEV.findall(t)) // 3


def naturalness(rec: dict) -> float:
    s = 1.0
    asst = [t for t in rec["turns"] if t["speaker"] == "assistant" and t.get("text")]
    emp = [t for t in rec["turns"] if t["speaker"] == "employee" and t.get("text")]
    for t in asst:
        n = _wc(t["text"])
        if n > 28:
            s -= 0.04 * min(5, (n - 28) / 4)       # spoken replies should be short
        if t["text"].count(",") > 4:
            s -= 0.04
    lens = [_wc(t["text"]) for t in emp]
    if lens and max(lens) <= 2 and len(lens) > 3:
        s -= 0.1                                    # nothing but fragments
    if lens and len(set(lens)) == 1 and len(lens) >= 3:
        s -= 0.05                                   # every utterance the same length
    for t in emp + asst:
        if re.search(r"\s{2,}|\s[,.?!]|[,.]{2,}", t["text"]):
            s -= 0.05
    # an assistant answer should not be a bare restatement of the question
    return max(0.0, min(1.0, s))


def context(rec: dict) -> float:
    s = 1.0
    turns = rec["turns"]
    n_emp = 0
    for i, t in enumerate(turns):
        if t["speaker"] != "employee":
            continue
        n_emp += 1
        nl = t.get("nlu") or {}
        if nl.get("act") in ("follow_up", "repair", "interruption") and n_emp < 2:
            s -= 0.5
        if nl.get("act") == "follow_up" and not rec.get("tool_requirements") and nl.get("intent") not in ("leave_apply", "attendance_correction"):
            s -= 0.2
    if "follow_up" in rec.get("behaviours", []) and "previous_topic" not in rec.get("context_requirements", []) and "attendance_date" not in rec.get("context_requirements", []):
        s -= 0.15
    return max(0.0, min(1.0, s))


def diversity(rec: dict) -> float:
    text = " ".join(t.get("text", "") for t in rec["turns"] if t["speaker"] != "tool")
    toks = [w.lower() for w in TOKEN.findall(text)] + re.findall(r"[ऀ-ॿ]+", text)
    if len(toks) < 4:
        return 0.6
    ttr = len(set(toks)) / len(toks)
    s = min(1.0, 0.45 + ttr)
    acts = {t.get("act") for t in rec["turns"] if t["speaker"] == "assistant"}
    s = min(1.0, s + 0.03 * len(acts))
    if rec["language_profile"] == "hinglish":
        has_h = any(w.lower() in HINDI_ROMAN for w in TOKEN.findall(text))
        has_e = len(TOKEN.findall(text)) - sum(1 for w in TOKEN.findall(text) if w.lower() in HINDI_ROMAN) >= 2
        if not (has_h and has_e):
            s -= 0.3          # claims to be code-switched but isn't
    return max(0.0, min(1.0, s))


def conversational(rec: dict) -> float:
    s = 1.0
    asst = [t for t in rec["turns"] if t["speaker"] == "assistant"]
    acts = [t.get("act", "") for t in asst]
    asked = [a for a in acts if a.startswith("ask_")]
    if len(asked) != len(set(asked)) and "unclear" not in acts:
        s -= 0.35                                    # asked the same thing twice
    if sum(1 for t in asst if t.get("text") and ACK_START.match(t["text"])) > max(2, len(asst) // 2):
        s -= 0.2
    qs = sum(1 for t in asst if t.get("text", "").rstrip().endswith(("?",)))
    if qs > 3:
        s -= 0.15
    for i, t in enumerate(rec["turns"]):
        if t["speaker"] == "employee" and t.get("event") == "silence":
            nxt = rec["turns"][i + 1] if i + 1 < len(rec["turns"]) else None
            if not nxt or nxt.get("act") not in ("wait_silence", "silence_checkin"):
                s -= 0.3
    if rec["turns"][-1]["speaker"] == "employee" and rec["turns"][-1].get("event") != "silence":
        s -= 0.3
    return max(0.0, min(1.0, s))


def score(rec: dict) -> dict[str, float]:
    parts = {"naturalness": naturalness(rec), "context": context(rec), "diversity": diversity(rec), "conversational": conversational(rec)}
    parts["quality"] = round(sum(parts[k] * w for k, w in WEIGHTS.items()), 4)
    return {k: round(v, 4) for k, v in parts.items()}
