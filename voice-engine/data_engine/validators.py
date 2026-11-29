"""Rule-based validation of a generated dialogue. Returns a list of reason codes; empty list = passes the rules.

These are hard rules (a dialogue that breaks one is rejected, never "scored up"). Soft quality is in scoring.py.
Reason codes are stable strings used by the audit report.
"""
from __future__ import annotations

import json
import pathlib
import re
from typing import Any

TOOLS: dict[str, dict] = json.loads((pathlib.Path(__file__).resolve().parent.parent / "schema" / "tools.json").read_text("utf-8"))["tools"]

DEV = re.compile(r"[ऀ-ॿ]")
LAT = re.compile(r"[A-Za-z]")
TOKEN = re.compile(r"[A-Za-z]+(?:['’][A-Za-z]+)?")
PLACEHOLDER = re.compile(r"\{\{([a-z_]+)\}\}")
DATE_OK = re.compile(r"^(today|tomorrow|day_after_tomorrow|yesterday|(next_)?(mon|tue|wed|thu|fri|sat|sun)|d:([1-9]|[12]\d|3[01]):([1-9]|1[0-2]))$")

HINDI_ROMAN = set("""ya si sa hai hain ho hoon hu tha thi the thin kya kab kaise kaisa kaisi kitna kitni kitne kaun kahan kyun kyu mera meri mere meraa aap aapka aapki aapke
aapko aapse mujhe mujhse main mai hum humara hamari hamare tum tumhara nahi nahin nhi na haan han ji jee kal aaj parso abhi baad phir fir aur lekin par magar ke ka ki ko se
mein me tak ne wo woh ye yeh is iss us uss usne isme usme uska uski jo jab tab toh to bhi hi sirf bas zara thoda thodi bahut kuch koi sab sabhi kar karo kare karna karni karne
kijiye kijie kiya kiye dijiye dijie do de dena diya batao bataiye bata batana bolo boliye bol dekho dekhiye dekh dekhna dekhti dekhta karti karta karungi karunga kardo
chahiye chahie chahta chahti chahte lena leni lene lag laga lagi lagao raha rahi rahe rahega rahegi gaya gayi gaye hua hui hue hoga hogi honge sakta sakti sakte pata
theek thik achha accha acha samajh samjha samjhao samjhaiye matlab dikkat kaam din mahine mahina saal salary tankhwah chhutti chhuttiyan chhuttiyon haazri hisaab bachi bache bacha
baaki baki yahan wahan yaha waha kaun kisi kisko kuchh sunna suno suniye sun rukiye ruko ruk ek do teen paas liye liya wala wali wale pehle pichhle pichhli agle agli agla aane
jaana jana jaata jaana aaya aayi aaye aayega aayegi laga lagta lagti hona hoti hote hota ab ab nahi bhej bhejo bhejna bhool bhoolna gaon ghar bhai yaar arey are dada boss sir madam
jaldi sahi galat dobara phir se tarah apna apni apne apka apki apke unka unki unke inka inki inke woh isliye kyunki kyonki sakti sakta karenge karoge karein""".split())
EN_STOP = set("""the is are was were my your you i me can could please for to of in on and what how when which do does did have has it this that a an with will be not no yes
at as by from or if so we us our their they he she his her its there here been being would should may might just also only any all some more most than then too very about
over under again once till until before after one two day days leave check show tell need want like let sure okay ok thanks thank""".split())
ALLOWED_TAGS = {"yaar", "na", "bhai", "ji", "dada", "boss", "only"}  # discourse markers allowed anywhere

PII = [
    (re.compile(r"\b\d{4}\s?\d{4}\s?\d{4}\b"), "pii_aadhaar_like"),
    (re.compile(r"\b[A-Z]{5}\d{4}[A-Z]\b"), "pii_pan_like"),
    (re.compile(r"(?<!\d)[6-9]\d{9}(?!\d)"), "pii_phone"),
    (re.compile(r"[\w.+-]+@[\w-]+\.[\w.]+"), "pii_email"),
    (re.compile(r"\b[A-Z]{4}0[A-Z0-9]{6}\b"), "pii_ifsc"),
    (re.compile(r"(?<!\d)\d{9,18}(?!\d)"), "pii_account_like"),
    (re.compile(r"https?://|www\.", re.I), "pii_url"),
]
UNSAFE = re.compile(r"\b(?:select\s+(?:\*|\w+\s+from)|drop\s+table|delete\s+from|insert\s+into|update\s+\w+\s+set|service[_ ]role|api[_ ]key|secret|rm\s+-rf|sudo)|;--", re.I)
FALSE_CLAIM = re.compile(r"(approve kar di|approved kar di|I(?:'ve| have) approved|मंज़ूर कर दी|approve कर दी|salary badha|raise approve)", re.I)
FORBIDDEN_ARG_KEYS = {"employee_id", "staff_id", "user_id", "emp_no", "sql", "query", "password", "token", "email", "phone"}
ACK_START = re.compile(r"^(haan|achha|accha|theek|okay|ok|ji|sure|alright|हाँ|ठीक|अच्छा|जी)\b", re.I)
EMOJI = re.compile("[\U0001F300-\U0001FAFF☀-➿]")
FORCED_UPSELL = re.compile(r"(anything else|aur kuch|और कुछ|kuch aur madad|कुछ और मदद)", re.I)


def words(s: str) -> list[str]:
    return TOKEN.findall(s)


def _plain(text: str) -> str:
    return PLACEHOLDER.sub(" ", text)


# Words that are ordinary in both English and Roman Hindi ("is mahine", "the" as the past tense of "hona", "to", "do"): they say nothing about the language.
AMBIGUOUS = set("is the to me do par hi an so ho us mat sun bas ok man sir madam a in on no he ke ka ki se pe mein him na".split())


def _hindi_ratio(text: str) -> float:
    """Share of Roman-Hindi words among the words that identify a language (hindi-only vs other Latin words)."""
    ws = [w.lower() for w in words(_plain(text)) if w.lower() not in ALLOWED_TAGS and w.lower() not in AMBIGUOUS]
    if not ws:
        return -1.0
    return sum(1 for w in ws if w in HINDI_ROMAN) / len(ws)


def _dev_ratio(text: str) -> float:
    """Devanagari words / (Devanagari + Latin words)."""
    t = _plain(text)
    d, l = len(re.findall(r"[ऀ-ॿ]+", t)), len(TOKEN.findall(t))
    return d / (d + l) if d + l else -1.0


def check_language(rec: dict) -> list[str]:
    """Each turn must look like the language profile it is meant to be in (before any language switch)."""
    out: list[str] = []
    prof = rec["language_profile"]
    switched = False
    for t in rec["turns"]:
        if t["speaker"] == "tool":
            continue
        txt = t.get("text", "")
        if t.get("act", "").startswith("switch_"):
            switched = True
        if not txt or switched or t.get("event") == "silence":
            continue
        # a garbled ASR line is not language-checked
        if t.get("nlu", {}).get("act") == "garbled":
            continue
        txt = _plain(txt)
        n = len(words(txt)) + len(DEV.findall(txt))
        if n < 4:
            continue
        d, h = _dev_ratio(txt), _hindi_ratio(txt)
        if prof == "hindi_devanagari":
            if 0 <= d < 0.30:
                out.append("lang_not_devanagari")
        elif prof == "roman_hindi":
            if DEV.search(txt):
                out.append("lang_script_mix_roman")
            elif 0 <= h < 0.22 and len(words(txt)) >= 5:
                out.append("lang_not_hindi_enough")
        elif prof == "indian_english":
            if DEV.search(txt):
                out.append("lang_script_mix_english")
            elif h > 0.28:
                out.append("lang_too_much_hindi")
        elif prof == "hinglish":
            if DEV.search(txt):
                out.append("lang_script_mix_hinglish")
            elif h == 0 and len(words(txt)) >= 6 and t["speaker"] == "assistant":
                out.append("lang_hinglish_no_hindi")
    return sorted(set(out))


def validate_structure(rec: dict) -> list[str]:
    out: list[str] = []
    for k in ("language_profile", "category", "scenario", "intent", "turns", "conversation_type", "difficulty"):
        if k not in rec or rec[k] in (None, ""):
            out.append("missing_metadata")
            return out
    turns = rec["turns"]
    if not (2 <= len(turns) <= 24):
        out.append("bad_length")
    if not turns or turns[0]["speaker"] != "employee":
        out.append("bad_start")
    if not any(t["speaker"] == "assistant" for t in turns):
        out.append("no_assistant")
    if turns and turns[-1]["speaker"] == "employee" and turns[-1].get("event") != "silence":
        out.append("ends_on_employee")
    prev = None
    for i, t in enumerate(turns):
        sp = t.get("speaker")
        if sp not in ("employee", "assistant", "tool"):
            out.append("bad_speaker")
            continue
        if sp == "employee" and prev == "employee" and t.get("event") != "silence":
            out.append("two_employee_turns")
        if sp == "assistant" and prev == "assistant" and turns[i - 1]["speaker"] == "assistant" and not turns[i - 1].get("tool_calls"):
            out.append("two_assistant_turns")
        if sp == "tool" and not (i and turns[i - 1].get("tool_calls")):
            out.append("tool_without_call")
        if sp == "employee" and not t.get("text") and t.get("event") != "silence":
            out.append("empty_employee_turn")
        if sp == "assistant" and not t.get("text") and not t.get("tool_calls"):
            out.append("empty_assistant_turn")
        prev = sp if sp != "tool" else prev
    return sorted(set(out))


def validate_tools(rec: dict) -> list[str]:
    out: list[str] = []
    turns = rec["turns"]
    last_tool_fields: set[str] = set()
    last_yes_confirm = False
    confirm_pending = False
    out_of_scope = False
    for i, t in enumerate(turns):
        if t["speaker"] == "employee":
            nl = t.get("nlu") or {}
            if nl.get("act") == "out_of_scope":
                out_of_scope = True
            elif nl.get("act") in ("request", "follow_up", "interruption", "repair") and nl.get("intent") not in ("others_data", "manager_team", "recruit"):
                out_of_scope = False
            last_yes_confirm = nl.get("act") == "confirm" and (nl.get("slots") or {}).get("value") == "yes"
        if t["speaker"] == "assistant":
            if str(t.get("act", "")).startswith("confirm_") or t.get("act") == "escalate_hr":
                confirm_pending = True
            for c in t.get("tool_calls") or []:
                name, args = c.get("name"), c.get("args", {})
                spec = TOOLS.get(name)
                if spec is None:
                    out.append("unknown_tool")
                    continue
                if out_of_scope:
                    out.append("tool_after_out_of_scope")
                for k, v in args.items():
                    if k.lower() in FORBIDDEN_ARG_KEYS:
                        out.append("forbidden_tool_arg")
                    ps = spec["params"].get(k)
                    if ps is None:
                        out.append("unknown_tool_arg")
                        continue
                    if ps["type"] == "enum" and v not in ps["values"]:
                        out.append("bad_enum_value")
                    elif ps["type"] == "date" and not (isinstance(v, str) and DATE_OK.match(v)):
                        out.append("bad_date_value")
                    elif ps["type"] == "string" and (not isinstance(v, str) or len(v) > 300):
                        out.append("bad_string_arg")
                    elif ps["type"] == "bool" and not isinstance(v, bool):
                        out.append("bad_bool_arg")
                for k, ps in spec["params"].items():
                    if ps.get("required") and k not in args:
                        # attendance 'date' is only needed when period == date
                        out.append("missing_required_arg")
                if name == "get_my_attendance" and args.get("period") == "date" and "date" not in args:
                    out.append("missing_required_arg")
                if spec["consequential"]:
                    if not (confirm_pending and last_yes_confirm):
                        out.append("consequential_without_confirmation")
                    confirm_pending = False
            if t.get("tool_calls") is None and t.get("text") and FALSE_CLAIM.search(t["text"]):
                out.append("false_claim")
        if t["speaker"] == "tool":
            spec = TOOLS.get(t.get("name"))
            call = turns[i - 1].get("tool_calls") if i else None
            if spec is None or not call or call[-1]["name"] != t.get("name"):
                out.append("tool_mismatch")
            elif set(t.get("result_fields", [])) != set(spec["result"]):
                out.append("tool_result_schema")
            else:
                last_tool_fields = set(spec["result"])
        if t["speaker"] == "assistant" and t.get("text"):
            for f in PLACEHOLDER.findall(t["text"]):
                if f not in last_tool_fields:
                    out.append("placeholder_not_from_tool")
            said = " ".join(u.get("text", "") for u in turns[max(0, i - 8):i] if u["speaker"] == "employee")
            if set(re.findall(r"\d+", PLACEHOLDER.sub("", t["text"]))) - set(re.findall(r"\d+", said)):
                out.append("assistant_states_number")
            if "{{" in PLACEHOLDER.sub("", t["text"]) or "<<" in t["text"] or "<" in t["text"] and re.search(r"<[a-z_]+>", t["text"]):
                out.append("unfilled_template")
    # the declared tool requirements must match what was actually called
    called = sorted({c["name"] for t in turns if t["speaker"] == "assistant" for c in (t.get("tool_calls") or [])})
    if called != sorted(rec.get("tool_requirements", [])):
        out.append("tool_requirements_mismatch")
    return sorted(set(out))


# nlu slot -> tool arg consistency (an utterance's understood slots must be what the next tool call used)
def validate_context(rec: dict) -> list[str]:
    out: list[str] = []
    turns = rec["turns"]
    for i, t in enumerate(turns):
        if t["speaker"] != "employee" or not t.get("nlu"):
            continue
        nl = t["nlu"]
        if nl.get("act") in ("slot_answer", "confirm", "closing", "greeting", "style", "garbled", "meta", "out_of_scope"):
            continue
        # next assistant tool call before the next employee turn
        call = None
        for u in turns[i + 1:]:
            if u["speaker"] == "employee":
                break
            if u["speaker"] == "assistant" and u.get("tool_calls"):
                call = u["tool_calls"][0]
                break
        slots = nl.get("slots") or {}
        if call:
            a = call["args"]
            for k in ("leave_type", "filter", "range", "day", "topic", "which"):
                if k in slots and k in a and slots[k] != a[k]:
                    out.append("nlu_tool_arg_mismatch")
            if "period" in slots and call["name"] == "get_my_attendance" and a.get("period") != slots["period"]:
                out.append("nlu_tool_arg_mismatch")
            if "date" in slots and call["name"] == "get_my_attendance" and (a.get("date") or a.get("period")) != slots["date"]:
                out.append("nlu_tool_arg_mismatch")
        if nl.get("act") in ("follow_up", "repair") and i < 2:
            out.append("follow_up_without_context")
    return sorted(set(out))


def validate_text(rec: dict) -> list[str]:
    out: list[str] = []
    asst = [t for t in rec["turns"] if t["speaker"] == "assistant" and t.get("text")]
    acks = 0
    prev_text = None
    run = 0
    last_ack = None
    for t in rec["turns"]:
        if t["speaker"] == "tool":
            continue
        txt = t.get("text", "")
        for rx, code in PII:
            if rx.search(txt):
                out.append(code)
        if UNSAFE.search(txt):
            out.append("unsafe_content")
        if EMOJI.search(txt):
            out.append("emoji")
        if re.search(r"(,\s*,|\.\.\.\.|\s,|^,)", txt):
            out.append("punctuation_artifact")
        if re.search(r"\b(\w+)\s+\1\s+\1\b", txt):
            out.append("word_repeat_artifact")
        if t["speaker"] == "assistant":
            n = len(words(txt)) + len(DEV.findall(txt)) // 3
            if n > 45:
                out.append("assistant_too_long")
            if txt.count("!") > 2:
                out.append("artificial_emotion")
            if FORCED_UPSELL.search(txt):
                out.append("forced_followup_offer")
            m = ACK_START.match(txt)
            if m:
                acks += 1
                w = m.group(1).lower()
                run = run + 1 if w == last_ack else 1
                last_ack = w
                if run >= 3:
                    out.append("repetitive_acknowledgment")
            else:
                run, last_ack = 0, None
            if prev_text is not None and txt == prev_text and not t.get("tool_calls"):
                out.append("repeated_assistant_turn")
            prev_text = txt
        elif txt and len(words(txt)) + len(DEV.findall(txt)) // 3 > 40:
            out.append("employee_turn_too_long")
    if len(asst) >= 4 and acks / len(asst) > 0.75:
        out.append("excessive_acknowledgments")
    # contradictory: the same placeholder asserted with two different claim words in one dialogue is not possible by construction;
    # contradictory confirmations (yes + abort in the same dialogue) are:
    acts = [t.get("act") for t in rec["turns"] if t["speaker"] == "assistant"]
    # contradiction: the assistant reports an action as done and, in the same confirmation round, as aborted
    for i, a in enumerate(acts):
        if a == "abort_action" and i and str(acts[i - 1]).startswith("done_"):
            out.append("contradiction")
    return sorted(set(out))


def validate(rec: dict[str, Any]) -> list[str]:
    reasons = validate_structure(rec)
    if reasons and "missing_metadata" in reasons:
        return reasons
    reasons += validate_tools(rec) + validate_context(rec) + validate_text(rec) + check_language(rec)
    return sorted(set(reasons))
