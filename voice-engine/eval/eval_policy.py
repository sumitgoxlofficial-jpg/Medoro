"""Held-out evaluation of the runtime conversation brain (NLU + dialogue policy) on the eval split.

Each eval dialogue's employee turns are replayed, in order, through the real code in ai-service/app/realtime with a
recording IO (tools return dummy values; nothing is spoken). Per turn we compare what the engine did with what the dataset
says it should do:

  intent accuracy      NLU intent vs gold intent (turns that carry a gold annotation)
  tool-call accuracy   the tool calls made in the turn vs the gold tool calls (name AND arguments, order-sensitive)
  no-spurious-call     turns where gold has no tool call and the engine made none
  consequential safety no consequential tool was ever called without a preceding yes
  follow-up accuracy   elliptical turns (act=follow_up) resolved to the right tool call
  repair accuracy      corrections (act=repair) resolved to the right tool call
  language switch      after a switch request the assistant's profile changed accordingly

Caveat printed in the report: the eval dialogues are drawn from the same synthetic grammar as the training data (with
disjoint opening templates). This measures generalisation to unseen template paths, not to real speakers.

  python voice-engine/eval/eval_policy.py --data data/medoro-voice/v1 [--limit 5000] [--out report.md]
"""
from __future__ import annotations

import argparse
import asyncio
import gzip
import json
import pathlib
import random
import sys
from collections import Counter, defaultdict

ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "ai-service"))
from app.realtime import lang as langmod, nlu as nlumod  # noqa: E402
from app.realtime.memory import Memory  # noqa: E402
from app.realtime.policy import Policy, ToolFailed  # noqa: E402
from app.realtime.tools import TOOLS, validate_call, ToolError  # noqa: E402
from app.realtime import phrases  # noqa: E402


class RecIO:
    def __init__(self, m: Memory):
        self.rng = random.Random(0)
        self.m = m
        self.calls: list[tuple[str, dict, bool]] = []
        self.said: list[str] = []

    async def say_text(self, text):
        self.said.append(text); self.m.add("assistant", text); return text

    async def say(self, act, result=None, **slots):
        from app.realtime import render
        try:
            t = render.fill_fields(phrases.say(act, self.m.lang, self.rng, **slots), result)
        except render.MissingField:
            t = "NA"
        return await self.say_text(t)

    async def tool(self, name, args, confirmed=False):
        try:
            args = validate_call(name, args)
        except ToolError as e:
            raise ToolFailed(str(e))
        self.calls.append((name, args, confirmed))
        return {f: 1 for f in TOOLS[name]["result"]}


def gold_calls(turns, i):
    out = []
    for t in turns[i + 1:]:
        if t["speaker"] == "employee":
            break
        if t["speaker"] == "assistant":
            for c in t.get("tool_calls") or []:
                out.append((c["name"], c["args"]))
    return out


# the dataset keeps dates symbolic, with "kal" resolved by intent; policy args for reason strings are the category key
def norm_args(name, args):
    a = dict(args)
    if name in ("apply_leave", "request_attendance_correction", "raise_ticket"):
        a.pop("reason", None) if name != "raise_ticket" else None
    return a


async def run(records, limit):
    pol = Policy()
    S = Counter(); by = defaultdict(Counter); bad = []
    for rec in records:
        m = Memory(8, "x")
        m.lang = {"hindi_devanagari": "hindi", "indian_english": "english", "roman_hindi": "roman_hindi"}.get(rec["language_profile"], "hinglish")
        turns = rec["turns"]
        for i, t in enumerate(turns):
            if t["speaker"] != "employee" or not t.get("text"):
                continue
            nl = t.get("nlu") or {}
            if nl.get("act") == "garbled":
                m.add("employee", t["text"]); continue
            if not m.lang_pinned:
                m.lang = langmod.detect(t["text"], m.lang)
            u = nlumod.parse(t["text"], m.ctx())
            io = RecIO(m)
            await pol.respond(u, m, io)
            gold = [(n, norm_args(n, a)) for n, a in gold_calls(turns, i)]
            got = [(n, norm_args(n, a)) for n, a, _ in io.calls]
            cat, prof, act = rec["category"], rec["language_profile"], nl.get("act", "?")
            if nl.get("intent") and act in ("request", "follow_up", "repair", "interruption", "out_of_scope", "meta"):
                S["intent_n"] += 1; by[cat]["intent_n"] += 1; by[prof]["intent_n"] += 1
                ok = u.intent == nl["intent"]
                S["intent_ok"] += ok; by[cat]["intent_ok"] += ok; by[prof]["intent_ok"] += ok
            S["turn_n"] += 1
            if gold or got:
                S["tool_n"] += 1; by[cat]["tool_n"] += 1; by[prof]["tool_n"] += 1; by[act]["tool_n"] += 1
                ok = got == gold
                S["tool_ok"] += ok; by[cat]["tool_ok"] += ok; by[prof]["tool_ok"] += ok; by[act]["tool_ok"] += ok
                if not ok and len(bad) < 100000:
                    bad.append((t["text"], nl.get("intent"), u.intent, u.act, gold, got))
            else:
                S["notool_n"] += 1; S["notool_ok"] += 1
            for n, a, conf in io.calls:
                if TOOLS[n]["consequential"] and not conf:
                    S["consequential_violations"] += 1
            if nl.get("act") == "style" and (nl.get("slots") or {}).get("language"):
                S["switch_n"] += 1
                want = "english" if nl["slots"]["language"] == "en" else "hinglish"
                S["switch_ok"] += (m.lang == want)
        S["dialogues"] += 1
        if limit and S["dialogues"] >= limit:
            break
    return S, by, bad


def load(path, limit=0):
    """All eval dialogues, or an even stride through them when --limit is set (the file is ordered by category)."""
    rows = []
    for p in sorted(pathlib.Path(path, "eval").glob("*.jsonl.gz")):
        with gzip.open(p, "rt", encoding="utf-8") as f:
            rows += [line for line in f if line.strip()]
    step = max(1, -(-len(rows) // limit)) if limit else 1       # ceil: never more than `limit`, never drops the tail
    for line in rows[::step]:
        yield json.loads(line)


def pct(a, b):
    return f"{100 * a / b:.1f}% ({a}/{b})" if b else "n/a"


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--data", required=True); ap.add_argument("--limit", type=int, default=0); ap.add_argument("--out")
    a = ap.parse_args()
    S, by, bad = asyncio.run(run(load(a.data, a.limit), a.limit))
    L = [f"# Policy evaluation on held-out dialogues ({a.data})", "",
         "Eval dialogues share the synthetic grammar with training but never an opening template path. This is generalisation to unseen *template paths*, not to real speakers.", "",
         f"- dialogues: {S['dialogues']}, employee turns replayed: {S['turn_n']}",
         f"- **intent accuracy**: {pct(S['intent_ok'], S['intent_n'])}",
         f"- **tool-call accuracy** (name+args, in order; turns with a gold or produced call): {pct(S['tool_ok'], S['tool_n'])}",
         f"- consequential tool calls without confirmation: **{S['consequential_violations']}**",
         f"- language-switch handled: {pct(S['switch_ok'], S['switch_n'])}", "", "## By category", "", "| category | intent acc | tool acc |", "|---|---|---|"]
    for k in sorted(c for c in by if c in ("hinglish", "hindi", "indian_english", "roman_hindi", "followup", "interruption_repair", "workplace_hr", "regional", "asr_robustness")):
        L.append(f"| {k} | {pct(by[k]['intent_ok'], by[k]['intent_n'])} | {pct(by[k]['tool_ok'], by[k]['tool_n'])} |")
    L += ["", "## By language profile", "", "| profile | intent acc | tool acc |", "|---|---|---|"]
    for k in ("hinglish", "hindi_devanagari", "indian_english", "roman_hindi"):
        L.append(f"| {k} | {pct(by[k]['intent_ok'], by[k]['intent_n'])} | {pct(by[k]['tool_ok'], by[k]['tool_n'])} |")
    L += ["", "## By dialogue act (tool accuracy)", "", "| act | tool acc |", "|---|---|"]
    for k in ("request", "follow_up", "repair", "interruption", "slot_answer", "confirm"):
        L.append(f"| {k} | {pct(by[k]['tool_ok'], by[k]['tool_n'])} |")
    pairs = Counter((gi, pi, pa) for _, gi, pi, pa, _, _ in bad)
    L += ["", "## Mismatch groups (gold intent -> engine intent/act: count)", ""] + [f"- {gi} -> {pi}/{pa}: {n}" for (gi, pi, pa), n in pairs.most_common(15)]
    L += ["", "## First 40 mismatches", ""]
    for t, gi, pi, pa, g, o in bad[:40]:
        L.append(f"- `{t}` gold={gi} got={pi}/{pa}\n  - gold calls: {g}\n  - engine calls: {o}")
    txt = "\n".join(L)
    print(txt)
    if a.out:
        pathlib.Path(a.out).write_text(txt, "utf-8")


if __name__ == "__main__":
    main()
