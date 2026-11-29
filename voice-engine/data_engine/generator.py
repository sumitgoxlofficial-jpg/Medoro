"""Builds one dialogue for a dataset category. Pure function of (category, seed): the same seed gives the same dialogue."""
from __future__ import annotations

import hashlib
import random
from typing import Any

from . import flows as F
from . import grammar as G
from . import lexicon as L

CATEGORIES = {
    "hinglish": 350_000, "hindi": 200_000, "indian_english": 200_000, "roman_hindi": 100_000, "followup": 50_000,
    "interruption_repair": 30_000, "workplace_hr": 30_000, "regional": 20_000, "asr_robustness": 20_000,
}
assert sum(CATEGORIES.values()) == 1_000_000

GENERAL = {"leave_balance": 12, "attendance_missing": 9, "attendance_query": 7, "payslip": 9, "leave_apply": 10, "leave_status": 5, "leave_cancel": 3,
           "attendance_correction": 5, "tasks": 6, "holidays": 4, "shift": 4, "policy": 6, "kpi": 2, "courses": 2, "ticket": 4, "complaint": 2,
           "others_data": 2, "identity": 2, "smalltalk": 3, "manager_team": 1, "recruit": 1, "onboarding": 1}
WORKPLACE = {"complaint": 10, "ticket": 9, "policy": 10, "leave_apply": 8, "kpi": 5, "courses": 5, "others_data": 6, "manager_team": 6, "onboarding": 6,
             "tasks": 8, "leave_status": 6, "leave_cancel": 4, "attendance_correction": 8, "recruit": 4, "payslip": 4, "identity": 2}
FOLLOW_W = {"leave_balance": 30, "attendance_query": 20, "payslip": 18, "tasks": 8, "holidays": 6, "shift": 6, "attendance_missing": 12}

PROFILE_W = {
    "hinglish": {"hinglish": 1},
    "hindi": {"hindi": 1},
    "indian_english": {"english": 1},
    "roman_hindi": {"roman_hindi": 1},
    "followup": {"hinglish": 40, "hindi": 15, "english": 25, "roman_hindi": 20},
    "interruption_repair": {"hinglish": 40, "hindi": 15, "english": 25, "roman_hindi": 20},
    "workplace_hr": {"hinglish": 35, "hindi": 20, "english": 30, "roman_hindi": 15},
    "regional": {"hinglish": 40, "english": 40, "roman_hindi": 20},
    "asr_robustness": {"hinglish": 40, "hindi": 10, "english": 30, "roman_hindi": 20},
}
LANG_LABEL = {"hinglish": "hinglish", "hindi": "hindi_devanagari", "english": "indian_english", "roman_hindi": "roman_hindi"}


def _wchoice(rng: random.Random, weights: dict[str, int]) -> str:
    ks = list(weights)
    return rng.choices(ks, [weights[k] for k in ks])[0]


def build(category: str, seed: int) -> dict[str, Any]:
    """Raises flows.Retry when a random draw can't be completed; the caller draws again with the next seed."""
    rng = random.Random(seed)
    profile = _wchoice(rng, PROFILE_W[category])
    d = F.Dlg(rng=rng, profile=profile, start_profile=profile)
    if category == "regional":
        d.region = rng.choice(L.REGIONS)
    if category == "asr_robustness":
        d.noise = "light"

    # a greeting exchange sometimes comes first
    if rng.random() < 0.10 and category not in ("asr_robustness",):
        i = rng.randrange(3)
        d.raw_user(G.USER["smalltalk"][profile][min(i, len(G.USER["smalltalk"][profile]) - 1)], {"intent": "smalltalk", "slots": {}, "act": "greeting"}, "greet")
        d.asst("greet")
        d.behaviours.add("greeting")

    weights = FOLLOW_W if category == "followup" else WORKPLACE if category == "workplace_hr" else GENERAL
    intent = _wchoice(rng, weights)
    st = F.flow_first(d, intent)
    if intent == "smalltalk":
        # a greeting that leads somewhere: the employee then asks for something real (or just ends there, with no closing line)
        if rng.random() < 0.75:
            intent = _wchoice(rng, {k: v for k, v in weights.items() if k not in ("smalltalk", "identity")})
            st = F.flow_first(d, intent)
        else:
            return _record(category, d, seed)

    if category == "followup":
        n = rng.choice([2, 2, 3])
        for _ in range(n):
            nxt = F.follow_up(d, st)
            if nxt is None:
                break
            st = nxt
        if "follow_up" not in d.behaviours:
            raise F.Retry()
    elif category == "interruption_repair":
        ops = rng.sample(["repair", "interrupt", "style", "later_or_silence", "style2"], rng.choice([1, 2, 2, 3]))
        done = 0
        for op in ops:
            if op == "repair":
                nxt = F.repair(d, st)
                st, done = (nxt, done + 1) if nxt else (st, done)
            elif op == "interrupt":
                nxt = F.interrupt(d, st)
                st, done = (nxt, done + 1) if nxt else (st, done)
            elif op in ("style", "style2"):
                if F.style_request(d, st):
                    done += 1
            elif op == "later_or_silence" and d.turns and d.turns[-1]["speaker"] == "assistant":
                (F.silence_moment(d) if rng.random() < 0.5 else None)
                done += d.behaviours.__contains__("silence")
        if not (d.behaviours & {"repair", "interruption", "verbosity_short", "explain_differently", "repeat_request", "language_switch", "silence", "deferred_action", "declined_action"}):
            raise F.Retry()
    elif category == "asr_robustness":
        # sometimes the transcript is so damaged the assistant must ask again
        pass
    else:
        # ordinary conversations: some get a follow-up, a repair, or a style request
        x = rng.random()
        if x < 0.30:
            nxt = F.follow_up(d, st)
            st = nxt or st
        elif x < 0.38:
            st = F.repair(d, st) or st
        elif x < 0.43:
            F.style_request(d, st)

    if category == "asr_robustness" and rng.random() < 0.35:
        _asr_recovery(d, rng)

    if d.turns[-1]["speaker"] == "assistant" and rng.random() < 0.38:
        F.closing(d)

    d.behaviours.add("natural_speech") if any(k in " ".join(t.get("text", "") for t in d.turns if t["speaker"] == "employee") for k in ("umm", "matlab", "um", "uh", "मतलब")) else None
    return _record(category, d, seed)


def _asr_recovery(d: F.Dlg, rng: random.Random) -> None:
    """Prefix the dialogue with a heavily damaged first utterance; the assistant asks again instead of guessing."""
    first = next(i for i, t in enumerate(d.turns) if t["speaker"] == "employee" and t.get("nlu"))
    t = d.turns[first]
    damaged = F.asr_noise(t["text"], "heavy", d.start_profile, rng)
    if damaged.strip() == t["text"].strip().lower() or len(damaged.split()) < 2:
        return
    bad = {"speaker": "employee", "text": damaged, "nlu": {"intent": "unclear", "slots": {}, "act": "garbled"}}
    ask = {"speaker": "assistant", "text": "", "act": "unclear"}
    core, text, _ = d.render(G.ASSIST["unclear"][d.start_profile], {})
    ask["text"] = text
    d.turns[first:first] = [bad, ask]
    d.sk[first:first] = ["U:garbled", f"A:unclear:{core}"]
    d.behaviours.update(["asr_recovery", "clarification"])
    d.noise = "heavy"


def skeleton_hash(sk: list[str]) -> str:
    return hashlib.blake2b("|".join(sk).encode(), digest_size=8).hexdigest()


def _record(category: str, d: F.Dlg, seed: int) -> dict[str, Any]:
    turns = d.turns
    n_emp = sum(1 for t in turns if t["speaker"] == "employee" and t["text"])
    behaviours = sorted(d.behaviours)
    nturns = len(turns)
    diff = "easy" if nturns <= 4 and not behaviours else "hard" if (nturns >= 10 or len(behaviours) >= 4) else "normal"
    first_intent = d.intents[0] if d.intents else "unknown"
    sk_first = next((s for s in d.sk if s.startswith("U:")), "")
    # A regional discourse marker or ASR damage changes the words people actually say, so it is part of what makes the
    # dialogue distinct from the same template path spoken plainly. (Exact and near-duplicate checks on the real text still apply.)
    mode = f"|R:{d.region}" if d.region else ""
    mode += f"|N:{d.noise}" if d.noise else ""
    if mode:
        sk_first += mode
        d.sk = d.sk + [mode]
    return {
        "language_profile": LANG_LABEL[d.start_profile],
        "category": category,
        "scenario": first_intent,
        "conversation_type": "multi_turn" if n_emp >= 2 else "single_turn",
        "difficulty": diff,
        "turns": turns,
        "intent": first_intent,
        "behaviours": behaviours,
        "language_switches": d.switches,
        "region": d.region,
        "asr_noise": d.noise,
        "context_requirements": sorted(d.ctxreq),
        "tool_requirements": sorted(d.tools),
        "_sk": d.sk,
        "_sk_first": sk_first,
        "_sk_hash": skeleton_hash(d.sk),
        "_seed": seed,
    }
