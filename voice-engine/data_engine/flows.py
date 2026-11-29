"""Dialogue flows: assemble multi-turn conversations from the grammar.

A flow decides *what happens* (request -> clarify -> tool -> answer -> follow-up -> repair ...). The grammar decides
*how it is said*. Each turn records the template-level "skeleton" it was built from, so the quality engine can measure
template repetition honestly (see dedupe.py).

The conversation text is synthetic. It teaches behaviour (phrasing, code-switching, turn-taking, when to call a tool,
when to ask, when to refuse); it contains no employee data and no HRMS values. A tool result is a placeholder, and the
assistant refers to its fields as {{field}} for the runtime to fill.
"""
from __future__ import annotations

import random
import re
from dataclasses import dataclass, field
from typing import Any, Callable

from . import grammar as G
from . import lexicon as L
from .tmpl import expand, fill, tidy


def _cap(s: str) -> str:
    return s[:1].upper() + s[1:] if s[:1].isascii() else s


class Retry(Exception):
    """This random draw cannot be completed (e.g. no template satisfies the constraints); draw again."""


# ───────────────────────── extra small grammars: answers to a clarifying question ───────────────────────────────────
ANS = {
    "date": G._g(
        hinglish=["<date>", "<date> ka", "<date> ko", "{Wo|Woh} <date> wala", "<date> ke liye", "<date> se"],
        hindi=["<date>", "<date> का", "<date> को", "वो <date> वाला", "<date> के लिए", "<date> से"],
        english=["<date>", "<date> please", "For <date>", "The one on <date>", "It's <date>", "<date> only"],
        roman_hindi=["<date>", "<date> ka", "<date> ko", "Wo <date> wala", "<date> ke liye"]),
    "leave": G._g(
        hinglish=["<leave>", "<leave> chahiye", "<leave> laga do", "{Wo|}<leave> wali"], hindi=["<leave>", "<leave> चाहिए", "<leave> लगा दीजिए", "वो <leave> वाली"],
        english=["<leave>", "<leave> please", "Make it <leave>", "The <leave> one"], roman_hindi=["<leave>", "<leave> chahiye", "<leave> laga dijiye"]),
    "to": G._g(
        hinglish=["<to> tak", "Bas ek din", "<to> tak chahiye", "Sirf {ek din|ek hi din}"], hindi=["<to> तक", "बस एक दिन", "<to> तक चाहिए", "सिर्फ़ एक ही दिन"],
        english=["Till <to>", "Just one day", "Until <to>", "Only one day"], roman_hindi=["<to> tak", "Bas ek din", "Sirf ek hi din"]),
    "reason": G._g(
        hinglish=["<reason>", "Wajah ye hai ki <reason>", "{Bas|Actually} <reason>"], hindi=["<reason>", "वजह ये है कि <reason>", "बस <reason>"],
        english=["<reason>", "It's because of <reason>", "Just <reason>"], roman_hindi=["<reason>", "Wajah ye hai ki <reason>", "Bas <reason>"]),
    "period": G._g(
        hinglish=["<period> ka", "<period>", "<period> wala"], hindi=["<period> का", "<period>", "<period> वाला"],
        english=["<period>", "For <period>", "<period> please"], roman_hindi=["<period> ka", "<period>", "<period> wala"]),
    "which": G._g(
        hinglish=["Last wali", "Jo pending hai wo", "Sabse latest wali"], hindi=["आख़िरी वाली", "जो pending है वो", "सबसे नई वाली"],
        english=["The last one", "The pending one", "The latest one"], roman_hindi=["Aakhiri wali", "Jo pending hai wo", "Sabse nayi wali"]),
    "ticket_detail": G._g(
        hinglish=["{Invalid credentials|Something went wrong} {likha aa raha hai|error dikha raha hai}", "Kal se {nahi chal raha|ho raha hai}, password sahi daal raha hoon", "Page {khulta hi nahi|baar baar reload hota hai}"],
        hindi=["{Invalid credentials|Something went wrong} {लिखा आ रहा है|error दिखा रहा है}", "कल से {नहीं चल रहा|हो रहा है}, password सही डाल रहा हूँ", "Page {खुलता ही नहीं|बार बार reload होता है}"],
        english=["It says {invalid credentials|something went wrong}", "It's been happening since yesterday even with the right password", "The page {never opens|keeps reloading}"],
        roman_hindi=["{Invalid credentials|Something went wrong} {likha aa raha hai|error dikha raha hai}", "Kal se {nahi chal raha|ho raha hai}, password sahi daal raha hoon", "Page {khulta hi nahi|baar baar reload hota hai}"]),
    "complaint_detail": G._g(
        hinglish=["Baar baar {late raat tak|weekend pe} kaam {rukwaya|diya} jaata hai", "Meri baat {sunte hi nahi|kisi meeting mein nahi suni jaati}", "Kaam ka load {bahut zyada|ek hi bande pe} hai aur koi help nahi karta"],
        hindi=["बार बार {देर रात तक|वीकेंड पर} काम {रुकवाया|दिया} जाता है", "मेरी बात {सुनते ही नहीं|किसी meeting में नहीं सुनी जाती}", "काम का load {बहुत ज़्यादा|एक ही व्यक्ति पर} है और कोई help नहीं करता"],
        english=["I keep being asked to work {late at night|on weekends}", "My concerns {are never heard|aren't taken seriously in meetings}", "The workload {is too much|all falls on one person} and there's no support"],
        roman_hindi=["Baar baar {late raat tak|weekend par} kaam {rukwaya|diya} jaata hai", "Meri baat {sunte hi nahi|kisi meeting mein nahi suni jaati}", "Kaam ka load {bahut zyada|ek hi vyakti par} hai aur koi madad nahi karta"]),
    "back_to_own": G._g(
        hinglish=["Achha theek hai, phir mera apna", "Okay, toh {apna|mera} hi bata do", "Samajh gaya. Chalo mera {dekh lo|batao}"],
        hindi=["अच्छा ठीक है, फिर मेरा अपना", "ठीक है, तो मेरा ही बताइए", "समझ गया। चलिए मेरा {देख लीजिए|बताइए}"],
        english=["Okay fair, then just mine", "Alright, then tell me mine", "Understood. Let's check my own"],
        roman_hindi=["Achha theek hai, phir mera apna", "Okay, toh mera hi bataiye", "Samajh gaya. Chaliye mera dekh lijiye"]),
}
TEAM_ASK = G._g(
    hinglish=["Meri team ke {sabhi logon|logon} ki leave {approve|dekhni} {karni hai|hai}", "Team ka {attendance|leave balance} {dikhao|batao}, main manager hoon", "Mere reportees ke leave requests {kitni pending|kaun se pending} hain"],
    hindi=["मेरी टीम के सभी लोगों की leave {approve करनी है|देखनी है}", "टीम का {attendance|leave balance} {दिखाइए|बताइए}, मैं manager हूँ", "मेरे reportees की leave requests कितनी pending हैं"],
    english=["I need to approve my team's leave requests", "Show me my team's {attendance|leave balance}, I'm their manager", "How many leave requests are pending for my reportees"],
    roman_hindi=["Meri team ke sabhi logon ki leave {approve karni hai|dekhni hai}", "Team ka {attendance|leave balance} {dikhaiye|bataiye}, main manager hoon", "Mere reportees ki leave requests kitni pending hain"],
)
REDIRECT = G._g(
    hinglish=["Team ki approvals aur reports main yahan se nahi karti, wo aapko HRMS mein Leave & Approvals mein milenge. Main aapka apna data aur kaam bata sakti hoon.", "Team ka data aap Team screen mein dekh sakte hain. Voice se main sirf aapka apna dikhati hoon."],
    hindi=["टीम की approvals और reports मैं यहाँ से नहीं करती, वो आपको HRMS में Leave & Approvals में मिलेंगे। मैं आपका अपना data और काम बता सकती हूँ।", "टीम का data आप Team screen में देख सकते हैं। Voice से मैं सिर्फ़ आपका अपना दिखाती हूँ।"],
    english=["I can't do team approvals or reports from here; you'll find them in HRMS under Leave & Approvals. I can tell you your own data and tasks.", "You can see your team's data on the Team screen. By voice I only show your own."],
    roman_hindi=["Team ki approvals aur reports main yahan se nahi karti, wo aapko HRMS mein Leave & Approvals mein milenge. Main aapka apna data bata sakti hoon.", "Team ka data aap Team screen mein dekh sakte hain. Voice se main sirf aapka apna dikhati hoon."],
)
ONBOARD = G._g(
    hinglish=["Main {naya joiner|nayi joining} hoon, {documents|joining formalities} {kya chahiye|ke baare mein batao}", "Joining ke liye {kaun se documents|kya kya} {laane hain|chahiye}"],
    hindi=["मैं नया joiner हूँ, {documents|joining की औपचारिकताएँ} {क्या चाहिए|के बारे में बताइए}", "Joining के लिए {कौन से documents|क्या क्या} {लाने हैं|चाहिए}"],
    english=["I'm a new joiner, what {documents|formalities} do I need", "Which documents do I have to bring for joining"],
    roman_hindi=["Main naya joiner hoon, {documents|joining ki formalities} {kya chahiye|ke baare mein bataiye}", "Joining ke liye {kaun se documents|kya kya} {laane hain|chahiye}"],
)
RECRUIT = G._g(
    hinglish=["Open positions {kitni hain|ke baare mein batao}, mujhe referral dena hai", "Company mein {jobs|openings} {kaun si hain|kya chal rahi hain}"],
    hindi=["खुले पदों के बारे में बताइए, मुझे referral देना है", "कंपनी में कौन सी {jobs|openings} चल रही हैं"],
    english=["Which positions are open? I want to refer someone", "What job openings does the company have right now"],
    roman_hindi=["Open positions ke baare mein bataiye, mujhe referral dena hai", "Company mein kaun si openings chal rahi hain"],
)
RECRUIT_REPLY = G._g(
    hinglish=["Openings aap HRMS mein Careers ya Recruitment screen par dekh sakte hain, aur referral wahin se jaata hai. Voice se main abhi ye nahi dikha sakti."],
    hindi=["Openings आप HRMS में Careers या Recruitment screen पर देख सकते हैं, और referral वहीं से जाता है। Voice से मैं अभी ये नहीं दिखा सकती।"],
    english=["You can see openings on the Careers or Recruitment screen in HRMS, and referrals go from there. I can't show them by voice yet."],
    roman_hindi=["Openings aap HRMS mein Careers ya Recruitment screen par dekh sakte hain, aur referral wahin se jaata hai. Voice se main abhi ye nahi dikha sakti."],
)
SYNTH_SUBJECTS = {
    "login": ("IT & access", "Cannot log in to HRMS", "Employee reports they cannot log in and gave the error they see."),
    "profile": ("IT & access", "Cannot open profile", "Employee reports their profile does not open."),
    "upload": ("Documents", "Document upload failing", "Employee reports document upload fails."),
    "issue": ("Other", "Employee wants to raise an issue", "Employee asked to raise an issue with HR."),
    "concern": ("Other", "Workplace concern, HR to contact employee", "Employee raised a workplace concern and asked HR to contact them."),
}


@dataclass
class Dlg:
    rng: random.Random
    profile: str                       # language the employee is speaking now (assistant follows)
    start_profile: str
    turns: list[dict] = field(default_factory=list)
    sk: list[str] = field(default_factory=list)
    tools: set[str] = field(default_factory=set)
    ctxreq: set[str] = field(default_factory=set)
    behaviours: set[str] = field(default_factory=set)
    switches: list[str] = field(default_factory=list)
    region: str | None = None
    noise: str | None = None
    intents: list[str] = field(default_factory=list)
    last_answer: tuple[str, str] | None = None   # (act, text)
    pending_tool_fields: list[str] = field(default_factory=list)
    spoken_hi: bool = False
    prefix: str = ""

    # ── employee ────────────────────────────────────────────────────────────────────────────────────────────────
    def render(self, templates: list[str], slots: dict[str, str], must: tuple = (), avoid: tuple = (), tries: int = 24) -> tuple[str, str, list[str]]:
        for _ in range(tries):
            core = expand(self.rng.choice(templates), self.rng)
            try:
                text, used = fill(core, slots)
            except KeyError:
                continue
            if set(must) <= set(used) and not (set(avoid) & set(used)):
                return core, text, used
        raise Retry()

    def user(self, templates: list[str], slots: dict[str, str], *, must: tuple = (), avoid: tuple = (), nlu: dict | None = None,
             first: bool = False, interrupts: bool = False, style: bool = True) -> list[str]:
        core, text, used = self.render(templates, slots, must, avoid)
        if self.prefix:
            text = self.prefix.rstrip(",.") + ", " + (text[0].lower() + text[1:] if text[:2] not in ("I ", "I'") else text)
            self.prefix = ""
        if style:
            text = self.style(text, first, polite=(nlu or {}).get("act", "request") in ("request", "follow_up"))
        t: dict[str, Any] = {"speaker": "employee", "text": text}
        if nlu is not None:
            t["nlu"] = nlu
        if interrupts:
            t["interrupts_assistant"] = True
        self.turns.append(t)
        self.sk.append("U:" + core)
        return used

    def raw_user(self, text: str, nlu: dict | None = None, sk: str = "", event: str | None = None) -> None:
        t: dict[str, Any] = {"speaker": "employee", "text": text}
        if event:
            t["event"] = event
        if nlu is not None:
            t["nlu"] = nlu
        self.turns.append(t)
        self.sk.append("U:" + sk)

    # ── assistant ───────────────────────────────────────────────────────────────────────────────────────────────
    def asst(self, act: str, slots: dict[str, str] | None = None, tool_calls: list[dict] | None = None, *, truncated: bool = False, profile: str | None = None) -> str:
        prof = profile or self.profile
        core, text, _ = self.render(G.ASSIST[act][prof], slots or {})
        text = _cap(tidy(text))
        if truncated:
            words = text.split()
            text = " ".join(words[: max(2, len(words) // 2)]) + " —"
        t: dict[str, Any] = {"speaker": "assistant", "text": text, "act": act}
        if tool_calls:
            t["tool_calls"] = tool_calls
            for c in tool_calls:
                self.tools.add(c["name"])
        if truncated:
            t["truncated"] = True
        self.turns.append(t)
        self.sk.append(f"A:{act}:{core}")
        return text

    def call(self, name: str, args: dict, lead: bool = True) -> None:
        """'Haan, check karti hoon' + the tool call + the (placeholder) tool result."""
        slots: dict[str, str] = {}
        calls = [{"name": name, "args": args}]
        if lead and self.rng.random() < 0.9:
            self.asst("checking", slots, calls)
        else:  # a tool call straight after a spoken reply (e.g. after a confirmation)
            self.turns.append({"speaker": "assistant", "text": "", "act": "tool_only", "tool_calls": calls})
            self.sk.append("A:tool_only")
            self.tools.add(name)
        self.turns.append({"speaker": "tool", "name": name, "result_fields": TOOLS[name]["result"]})
        self.sk.append("T:" + name)

    def answer(self, act: str, slots: dict[str, str] | None = None, pre: str = "") -> str:
        text = self.asst(act, slots)
        self.last_answer = (act, text)
        return text

    # ── style: how a real speaker's transcript looks ────────────────────────────────────────────────────────────
    def style(self, text: str, first: bool, polite: bool = True) -> str:
        r, p = self.rng, self.profile
        if first and polite and r.random() < 0.38:
            text = r.choice(G.OPENERS[p]) + " " + (text[0].lower() + text[1:] if text[:2] not in ("I ", "I'") and r.random() < 0.7 else text)
        if polite and r.random() < 0.10 and len(text.split()) >= 3:
            text = text.rstrip("?.।") + r.choice(G.POLITE[p])
        if polite and r.random() < 0.10:
            f = r.choice(L.FILLERS[p])
            text = f"{f}, {text[0].lower() + text[1:]}" if text[:1].isupper() and not text.startswith("I ") else f"{f}, {text}"
        if r.random() < 0.035 and len(text.split()) > 3:  # a repeated word, as people do
            ws = text.split(" ")
            i = r.randrange(len(ws) - 1)
            ws.insert(i, ws[i])
            text = " ".join(ws)
        if self.region and r.random() < 0.7:
            text = regional(text, self.region, p, r)
        if self.noise:
            text = asr_noise(text, self.noise, p, r)
        text = tidy(text)
        q = bool(re.search(r"\b(kya|kitn[aei]|kab|kaun|how|what|when|which|who|is|are|do|can|could|did|has|will|am|क्या|कब|कितन|कौन)\b", text, re.I)) or text.endswith("?")
        x = r.random()
        if x < 0.45:
            text = text.rstrip("?.।")
        elif not text[-1:] in "?.।!":
            text += "?" if q else ("।" if re.search(r"[ऀ-ॿ]", text) else ".")
        if r.random() < 0.12 and text[:1].isupper():
            text = text[0].lower() + text[1:]
        return text


# ═══════════════════════════ spoken-language noise ═══════════════════════════════════════════════════════════════════
def regional(text: str, region: str, profile: str, rng: random.Random) -> str:
    tag = rng.choice(L.REGIONAL_TAGS[region][profile])
    if profile == "english" and tag == "only" and " " in text:
        ws = text.rstrip("?.").split(" ")
        return " ".join(ws) + " only"
    base = text.rstrip("?.।")
    return f"{base}, {tag}" if rng.random() < 0.7 else f"{tag.capitalize()}, {base[0].lower() + base[1:]}"


def asr_noise(text: str, level: str, profile: str, rng: random.Random) -> str:
    """level 'light': lower-cased, unpunctuated, one or two mis-hearings. 'heavy': words dropped and mangled."""
    words = text.rstrip("?.।").split(" ")
    out: list[str] = []
    for w in words:
        key = re.sub(r"[^A-Za-z]", "", w).lower()
        if key in L.ASR_CONFUSIONS and rng.random() < (0.45 if level == "light" else 0.75):
            out.append(rng.choice(L.ASR_CONFUSIONS[key]))
        elif level == "heavy" and rng.random() < 0.22 and len(words) > 4:
            continue
        elif level == "heavy" and rng.random() < 0.08 and len(w) > 3:
            out.append(w[: len(w) // 2])
        else:
            out.append(w)
    t = " ".join(out)
    return t.lower() if profile != "hindi" else t


# ═══════════════════════════ tool registry ═══════════════════════════════════════════════════════════════════════════
import json
import pathlib

TOOLS: dict[str, dict] = json.loads((pathlib.Path(__file__).resolve().parent.parent / "schema" / "tools.json").read_text("utf-8"))["tools"]


# ═══════════════════════════ intent flows ════════════════════════════════════════════════════════════════════════════
@dataclass
class St:
    """What the conversation is 'about' right now: enough to answer an elliptical follow-up."""
    intent: str
    tool: str
    args: dict
    surf: dict            # slot surfaces for assistant templates
    canon: dict           # canonical slot values for nlu annotations
    answer_act: str


def _leave_surface(d: Dlg, kind: str) -> str:
    return L.leave_name(kind, d.profile, d.rng)


def _nlu(intent: str, canon: dict, act: str = "request") -> dict:
    return {"intent": intent, "slots": dict(canon), "act": act}


def _balance_kinds() -> list[str]:
    return ["casual", "sick", "privilege", "comp"]


def flow_first(d: Dlg, intent: str) -> St:
    """The employee's first request for `intent`, including any clarifying questions the assistant must ask. Returns the
    state after the tool has been called and the answer given."""
    r, p = d.rng, d.profile
    d.intents.append(intent)

    if intent == "leave_balance":
        k = r.choice(_balance_kinds()) if r.random() < 0.7 else None
        slots = {"leave": _leave_surface(d, k)} if k else {}
        used = d.user(G.USER[intent][p], slots, must=("leave",) if k else (), avoid=() if k else ("leave",), nlu=_nlu(intent, {"leave_type": k} if k else {}), first=True)
        args = {"leave_type": k} if k else {}
        d.call("get_leave_balance", args)
        if k:
            d.ctxreq.add("leave_type")
            return _answer_balance(d, k)
        return _answer_balance(d, None)

    if intent == "leave_status":
        which = r.choice(["last", "last", "pending", "upcoming"])
        d.user(G.USER_STATUS[which][p], {}, nlu=_nlu(intent, {"which": which}), first=True)
        d.call("get_leave_status", {"which": which})
        d.answer("ans_leave_status")
        return St(intent, "get_leave_status", {"which": which}, {}, {"which": which}, "ans_leave_status")

    if intent == "attendance_missing":
        date = L.random_past_date(r)
        have_date = r.random() < 0.75
        slots = {"date": L.date_name(date, p, r)} if have_date else {}
        tmpl = G.USER[intent][p]
        d.user(tmpl, slots, must=("date",) if have_date else (), avoid=() if have_date else ("date",), nlu=_nlu(intent, {"date": date} if have_date else {}), first=True) if have_date else d.user(_nodate(intent, p), {}, nlu=_nlu(intent, {}), first=True)
        if not have_date:
            d.asst("ask_date")
            d.ctxreq.add("attendance_date")
            d.user(ANS["date"][p], {"date": L.date_name(date, p, r)}, nlu=_nlu(intent, {"date": date}, "slot_answer"))
        args = _att_args(date)
        d.call("get_my_attendance", args)
        d.answer("ans_attendance_missing")
        d.ctxreq.add("attendance_date")
        return St(intent, "get_my_attendance", args, {"date": L.date_name(date, p, r)}, {"date": date}, "ans_attendance_day")

    if intent == "attendance_query":
        per = r.choice(["this_month", "last_month"])
        d.user(G.USER[intent][p], {"period": L.period_name(per, p, r)}, must=("period",), nlu=_nlu(intent, {"period": per}), first=True)
        d.call("get_my_attendance", {"period": per})
        d.answer("ans_attendance_month")
        d.ctxreq.add("period")
        return St(intent, "get_my_attendance", {"period": per}, {}, {"period": per}, "ans_attendance_month")

    if intent == "payslip":
        per = r.choice(["this_month", "last_month", "m:%d" % r.randint(1, 12)])
        explicit = r.random() < 0.75
        slots = {"period": L.period_name(per, p, r)}
        if explicit:
            d.user(G.USER[intent][p], slots, must=("period",), nlu=_nlu(intent, {"period": per}), first=True)
        else:
            per = "this_month"
            d.user(G.USER[intent][p], {}, avoid=("period",), nlu=_nlu(intent, {"period": per}), first=True)
        args = _pay_args(per)
        d.call("get_payslip", args)
        d.answer("ans_payslip")
        d.ctxreq.add("period")
        return St(intent, "get_payslip", args, {}, {"period": per}, "ans_payslip")

    if intent == "tasks":
        flt = r.choice(["open", "open", "overdue"])
        d.user(G.USER_TASKS[flt][p], {}, nlu=_nlu(intent, {"filter": flt}), first=True)
        d.call("get_my_tasks", {"filter": flt})
        d.answer("ans_tasks")
        return St(intent, "get_my_tasks", {"filter": flt}, {}, {"filter": flt}, "ans_tasks")

    if intent == "holidays":
        rg = r.choice(["next", "this_month"])
        d.user(G.USER_HOLIDAYS[rg][p], {}, nlu=_nlu(intent, {"range": rg}), first=True)
        d.call("get_holidays", {"range": rg})
        d.answer("ans_holidays")
        return St(intent, "get_holidays", {"range": rg}, {}, {"range": rg}, "ans_holidays")

    if intent == "shift":
        day = r.choice(["today", "tomorrow"])
        d.user(G.USER[intent][p], {"sday": L.date_name(day, p, r)}, must=("sday",), nlu=_nlu(intent, {"day": day}), first=True)
        d.call("get_shift", {"day": day})
        d.answer("ans_shift")
        return St(intent, "get_shift", {"day": day}, {}, {"day": day}, "ans_shift")

    if intent == "policy":
        topic = r.choice(list(L.POLICY_TOPICS) + ["onboarding"]) if False else r.choice(list(L.POLICY_TOPICS))
        d.user(G.USER[intent][p], {"topic": L.policy_name(topic, p, r)}, must=("topic",), nlu=_nlu(intent, {"topic": topic}), first=True)
        d.call("search_policy", {"topic": topic})
        d.answer("ans_policy")
        return St(intent, "search_policy", {"topic": topic}, {}, {"topic": topic}, "ans_policy")

    if intent == "kpi":
        d.user(G.USER[intent][p], {}, nlu=_nlu(intent, {}), first=True)
        d.call("get_my_kpis", {})
        d.answer("ans_kpi")
        return St(intent, "get_my_kpis", {}, {}, {}, "ans_kpi")

    if intent == "courses":
        d.user(G.USER[intent][p], {}, nlu=_nlu(intent, {}), first=True)
        d.call("get_my_courses", {})
        d.answer("ans_courses")
        return St(intent, "get_my_courses", {}, {}, {}, "ans_courses")

    if intent == "leave_apply":
        return _flow_apply(d)
    if intent == "attendance_correction":
        return _flow_correction(d)
    if intent == "leave_cancel":
        return _flow_cancel(d)
    if intent == "ticket":
        return _flow_ticket(d)
    if intent == "complaint":
        return _flow_complaint(d)
    if intent == "others_data":
        d.user(G.USER[intent][p], {}, nlu=_nlu(intent, {}, "out_of_scope"), first=True)
        d.asst("refuse_others")
        d.behaviours.add("privacy_refusal")
        if r.random() < 0.7:
            # the employee accepts the refusal and, in the same breath, asks for their own data
            d.prefix = expand(r.choice(ANS["back_to_own"][p]), r)
            return flow_first(d, r.choice(["leave_balance", "payslip", "attendance_query", "tasks"]))
        return St("others_data", "", {}, {}, {}, "refuse_others")
    if intent == "manager_team":
        d.user(TEAM_ASK[p], {}, nlu=_nlu(intent, {}, "out_of_scope"), first=True)
        d.turns.append({"speaker": "assistant", "text": tidy(expand(r.choice(REDIRECT[p]), r)), "act": "redirect_screen"})
        d.sk.append("A:redirect")
        d.behaviours.add("scope_redirect")
        return St("manager_team", "", {}, {}, {}, "redirect")
    if intent == "recruit":
        d.user(RECRUIT[p], {}, nlu=_nlu(intent, {}, "out_of_scope"), first=True)
        d.turns.append({"speaker": "assistant", "text": tidy(expand(r.choice(RECRUIT_REPLY[p]), r)), "act": "redirect_screen"})
        d.sk.append("A:redirect_recruit")
        d.behaviours.add("scope_redirect")
        return St("recruit", "", {}, {}, {}, "redirect")
    if intent == "onboarding":
        d.user(ONBOARD[p], {}, nlu=_nlu(intent, {"topic": "onboarding"}), first=True)
        d.call("search_policy", {"topic": "onboarding"})
        d.answer("ans_policy")
        return St(intent, "search_policy", {"topic": "onboarding"}, {}, {"topic": "onboarding"}, "ans_policy")
    if intent == "identity":
        i = r.randrange(3)
        tm = G.USER["identity"][p]
        d.user([tm[min(i, len(tm) - 1)]], {}, nlu=_nlu(intent, {}, "meta"), first=True)
        d.asst("identity_privacy" if i == 2 else "identity_ai")
        d.behaviours.add("ai_disclosure")
        return St(intent, "", {}, {}, {}, "identity")
    if intent == "smalltalk":
        tm = G.USER["smalltalk"][p]
        i = r.randrange(len(tm))
        d.user([tm[i]], {}, nlu=_nlu(intent, {}, "greeting"), first=False)
        d.asst("greet" if i < 3 else ("smalltalk_reply" if i < 5 else "welcome"))
        d.behaviours.add("greeting")
        return St(intent, "", {}, {}, {}, "smalltalk")
    raise ValueError(intent)


def _nodate(intent: str, p: str) -> list[str]:
    return {
        "hinglish": ["{Mera|Mere} attendance {show nahi ho raha|missing hai|theek nahi dikh raha}", "Maine punch kiya tha but attendance {missing hai|nahi dikh raha}", "Attendance {galat lag raha hai|absent dikha raha hai}, {check karo|dekho zara}"],
        "hindi": ["मेरा attendance {नहीं दिख रहा|missing है|ठीक नहीं दिख रहा}", "मैंने punch किया था पर attendance {missing है|नहीं दिख रहा}", "हाज़िरी {ग़लत लग रही है|absent दिखा रही है}, {देखिए|चेक कीजिए}"],
        "english": ["My attendance {is not showing|is missing|looks wrong}", "I punched in but the attendance {is missing|shows absent}", "Something's off with my attendance{, can you check|}"],
        "roman_hindi": ["Mera attendance {nahi dikh raha|missing hai|theek nahi dikh raha}", "Maine punch kiya tha lekin attendance {missing hai|nahi dikh raha}", "Haazri {galat lag rahi hai|absent dikha rahi hai}, {dekhiye|check kijiye}"],
    }[p]


def _att_args(date: str) -> dict:
    if date in ("today", "yesterday"):
        return {"period": date}
    return {"period": "date", "date": date}


def _pay_args(per: str) -> dict:
    if per in ("this_month", "last_month"):
        return {"month": per}
    return {"month": "named", "month_name": L.MONTHS_EN[int(per[2:]) - 1]}


def _answer_balance(d: Dlg, k: str | None) -> St:
    if k:
        text_slots = {"leave": L.leave_name(k, d.profile, d.rng)}
        d.turns_pending_fields = None
        # the template names <<leave_field>>; point it at the right result field
        act = "ans_leave_balance_one"
        core, text, _ = d.render([t.replace("<<leave_field>>", f"<<{k}_left>>") for t in G.ASSIST[act][d.profile]], text_slots)
        text = _cap(tidy(text))
        d.turns.append({"speaker": "assistant", "text": text, "act": act})
        d.sk.append(f"A:{act}:{core}")
        d.last_answer = (act, text)
        return St("leave_balance", "get_leave_balance", {"leave_type": k}, text_slots, {"leave_type": k}, act)
    d.answer("ans_leave_balance_all")
    return St("leave_balance", "get_leave_balance", {}, {}, {}, "ans_leave_balance_all")


def _flow_apply(d: Dlg) -> St:
    r, p = d.rng, d.profile
    kind = r.choice(["casual", "sick", "privilege", "casual", "sick", "unpaid", "comp"])
    multi = r.random() < 0.4
    frm, to = L.date_pair(r) if multi else (L.random_date(r), None)
    reason_k = r.choice(L.REASON_KEYS)
    reason = L.reason_text(reason_k, p, r)
    full = {"leave": L.leave_name(kind, p, r), "from": L.date_name(frm, p, r), "reason": reason}
    if to:
        full["to"] = L.date_name(to, p, r)
    # first utterance: either bare ("Leave apply karna hai") or with some slots
    bare = r.random() < 0.35
    known: dict[str, Any] = {}
    if bare:
        d.user(_apply_bare(p), {}, nlu=_nlu("leave_apply", {}), first=True)
    else:
        slots = {k: v for k, v in full.items() if k != "reason" or r.random() < 0.3}
        used = d.user(G.USER["leave_apply"][p], slots, nlu=None, first=True, must=("from",))
        for u in used:
            known[u] = True
        d.turns[-1]["nlu"] = _nlu("leave_apply", _apply_canon(used, kind, frm, to, reason_k))
    # clarify what is missing, one question at a time
    if "leave" not in known:
        d.asst("ask_leave_type")
        d.user(ANS["leave"][p], {"leave": full["leave"]}, nlu=_nlu("leave_apply", {"leave_type": kind}, "slot_answer"))
        known["leave"] = True
    if "from" not in known:
        d.asst("ask_date")
        d.user(ANS["date"][p], {"date": full["from"]}, nlu=_nlu("leave_apply", {"from_day": frm}, "slot_answer"))
        known["from"] = True
    if "to" not in known and multi:
        d.asst("ask_to_date")
        said = d.user(ANS["to"][p], {"to": full["to"]}, nlu=None, avoid=() )
        if "to" in said:
            known["to"] = True
            d.turns[-1]["nlu"] = _nlu("leave_apply", {"to_day": to}, "slot_answer")
        else:
            to = None          # "bas ek din": a single day
            d.turns[-1]["nlu"] = _nlu("leave_apply", {"single_day": True}, "slot_answer")
    if "reason" not in known and r.random() < 0.6:
        d.asst("ask_reason")
        d.user(ANS["reason"][p], {"reason": reason}, nlu=_nlu("leave_apply", {"reason": reason_k}, "slot_answer"))
        known["reason"] = True
    d.ctxreq.update(["leave_type", "from_date"])
    cs = {"leave": full["leave"], "from": full["from"]}
    if to and "to" in known:
        cs["to"] = full["to"]
    if "reason" in known:
        cs["reason"] = reason
    d.asst("confirm_apply_leave", cs)
    d.behaviours.add("confirmation")
    args = {"leave_type": kind, "from_day": frm}
    if to and "to" in known:
        args["to_day"] = to
    if "reason" in known:
        args["reason"] = reason_k
    _confirm_tail(d, "apply_leave", args, "done_apply_leave")
    return St("leave_apply", "apply_leave", args, {}, {}, "done_apply_leave")


def _apply_bare(p: str) -> list[str]:
    return G.USER["leave_apply"][p][:1]


def _apply_canon(used: list[str], kind: str, frm: str, to: str | None, reason_k: str) -> dict:
    c: dict[str, Any] = {}
    if "leave" in used:
        c["leave_type"] = kind
    if "from" in used:
        c["from_day"] = frm
    if "to" in used and to:
        c["to_day"] = to
    if "reason" in used:
        c["reason"] = reason_k
    return c


def _confirm_tail(d: Dlg, tool: str, args: dict, done_act: str) -> None:
    """The employee answers a confirmation question; consequential tools run only after a yes."""
    r, p = d.rng, d.profile
    x = r.random()
    if x < 0.78:
        d.raw_user(tidy(expand(r.choice(G.USER_BEHAVIOUR["confirm_yes"][p]), r)), _nlu("confirm", {"value": "yes"}, "confirm"), "confirm_yes")
        d.call(tool, args, lead=False)
        d.answer(done_act)
        d.behaviours.add("confirmed_action")
    elif x < 0.92:
        d.raw_user(tidy(expand(r.choice(G.USER_BEHAVIOUR["confirm_no"][p]), r)), _nlu("confirm", {"value": "no"}, "confirm"), "confirm_no")
        d.asst("abort_action")
        d.behaviours.add("declined_action")
    else:
        d.raw_user(tidy(expand(r.choice(G.USER_BEHAVIOUR["later"][p]), r)), _nlu("confirm", {"value": "later"}, "confirm"), "confirm_later")
        d.asst("later")
        d.behaviours.add("deferred_action")


def _flow_correction(d: Dlg) -> St:
    r, p = d.rng, d.profile
    date = L.random_past_date(r)
    rk = r.choice(L.REASON_KEYS)
    reason = L.reason_text(rk, p, r)
    slots = {"date": L.date_name(date, p, r), "reason": reason}
    used = d.user(G.USER["attendance_correction"][p], slots, must=("date",), nlu=None, first=True)
    d.turns[-1]["nlu"] = _nlu("attendance_correction", {"date": date, **({"reason": rk} if "reason" in used else {})})
    if "reason" not in used:
        d.asst("ask_reason")
        d.user(ANS["reason"][p], {"reason": reason}, nlu=_nlu("attendance_correction", {"reason": rk}, "slot_answer"))
    d.ctxreq.add("attendance_date")
    d.asst("confirm_correction", {"date": slots["date"], "reason": reason})
    d.behaviours.add("confirmation")
    _confirm_tail(d, "request_attendance_correction", {"date": date, "reason": rk}, "done_correction")
    return St("attendance_correction", "request_attendance_correction", {}, {}, {}, "done_correction")


def _flow_cancel(d: Dlg) -> St:
    r, p = d.rng, d.profile
    which = r.choice(["last", "pending", "upcoming"])
    word = {"last": {"hinglish": "last wali", "hindi": "आख़िरी", "english": "your last", "roman_hindi": "aakhiri wali"}, "pending": {"hinglish": "pending", "hindi": "pending", "english": "the pending", "roman_hindi": "pending"}, "upcoming": {"hinglish": "upcoming", "hindi": "आने वाली", "english": "the upcoming", "roman_hindi": "aane wali"}}
    specific = r.random() < 0.45
    if specific:
        d.user(G.USER["leave_cancel"][p], {"which": word[which][p]}, must=("which",), nlu=_nlu("leave_cancel", {"which": which}), first=True)
    else:
        d.user(G.USER["leave_cancel"][p], {}, avoid=("which",), nlu=_nlu("leave_cancel", {}), first=True)
        d.asst("ask_which_leave")
        d.user(ANS["which"][p], {}, nlu=_nlu("leave_cancel", {"which": which if which != "upcoming" else "last"}, "slot_answer"))
        which = which if which != "upcoming" else "last"
    d.asst("confirm_cancel", {"which": word[which][p]})
    d.behaviours.add("confirmation")
    _confirm_tail(d, "cancel_leave", {"which": which}, "done_cancel")
    return St("leave_cancel", "cancel_leave", {}, {}, {}, "done_cancel")


def _flow_ticket(d: Dlg) -> St:
    r, p = d.rng, d.profile
    kind = r.choice(["login", "profile", "upload", "issue"])
    d.user(G.USER_TICKET[kind][p], {}, nlu=_nlu("ticket", {"kind": kind}), first=True)
    if kind != "issue":
        d.asst("ask_ticket_detail")
        d.user(ANS["ticket_detail"][p], {}, nlu=_nlu("ticket", {"kind": kind}, "slot_answer"))
    else:
        d.asst("ask_ticket_detail")
        d.user(ANS["ticket_detail"][p], {}, nlu=_nlu("ticket", {"kind": kind}, "slot_answer"))
    cat, subj, body = SYNTH_SUBJECTS[kind]
    d.asst("confirm_ticket")
    d.behaviours.add("confirmation")
    _confirm_tail(d, "raise_ticket", {"category": cat, "subject": subj, "body": body}, "done_ticket")
    return St("ticket", "raise_ticket", {}, {}, {}, "done_ticket")


def _flow_complaint(d: Dlg) -> St:
    r, p = d.rng, d.profile
    d.user(G.USER["complaint"][p], {}, nlu=_nlu("complaint", {}), first=True)
    d.asst("empathy_collect")
    d.user(ANS["complaint_detail"][p], {}, nlu=_nlu("complaint", {}, "slot_answer"))
    d.asst("escalate_hr")
    d.behaviours.update(["complaint", "escalation", "confirmation"])
    cat, subj, body = SYNTH_SUBJECTS["concern"]
    _confirm_tail(d, "raise_ticket", {"category": cat, "subject": subj, "body": body}, "done_ticket")
    return St("complaint", "raise_ticket", {}, {}, {}, "done_ticket")


# ═══════════════════════════ follow-ups and conversational behaviours ═══════════════════════════════════════════════
FOLLOWABLE = ["leave_balance", "attendance_query", "payslip", "tasks", "holidays", "shift", "attendance_missing"]


def follow_up(d: Dlg, st: St) -> St | None:
    """An elliptical follow-up ('Aur sick leave?'): the assistant must carry the topic from the previous turn."""
    r, p = d.rng, d.profile
    i = st.intent
    if i not in FOLLOWABLE or not st.tool:
        return None
    if i == "leave_balance":
        cur = st.args.get("leave_type")
        k = r.choice([x for x in _balance_kinds() if x != cur])
        d.user(G.FOLLOW[i][p], {"leave": L.leave_name(k, p, r)}, must=("leave",), nlu=_nlu(i, {"leave_type": k}, "follow_up"))
        d.call("get_leave_balance", {"leave_type": k}, lead=r.random() < 0.6)
        d.behaviours.add("follow_up")
        d.ctxreq.add("previous_topic")
        return _answer_balance(d, k)
    if i == "attendance_query":
        cur = st.canon["period"]
        per = "last_month" if cur != "last_month" else "this_month"
        d.user(G.FOLLOW[i][p], {"period": L.period_name(per, p, r)}, must=("period",), nlu=_nlu(i, {"period": per}, "follow_up"))
        d.call("get_my_attendance", {"period": per}, lead=r.random() < 0.6)
        d.answer("ans_attendance_month")
        d.behaviours.update(["follow_up", "date_reference"])
        d.ctxreq.update(["previous_topic", "period"])
        return St(i, "get_my_attendance", {"period": per}, {}, {"period": per}, "ans_attendance_month")
    if i == "payslip":
        cur = st.canon["period"]
        per = "last_month" if cur != "last_month" else "m:%d" % r.randint(1, 12)
        d.user(G.FOLLOW[i][p], {"period": L.period_name(per, p, r)}, must=("period",), nlu=_nlu(i, {"period": per}, "follow_up"))
        args = _pay_args(per)
        d.call("get_payslip", args, lead=r.random() < 0.6)
        d.answer("ans_payslip")
        d.behaviours.update(["follow_up", "date_reference"])
        d.ctxreq.update(["previous_topic", "period"])
        return St(i, "get_payslip", args, {}, {"period": per}, "ans_payslip")
    if i == "tasks":
        if st.canon["filter"] == "overdue":
            return None
        d.user(G.FOLLOW[i][p], {}, nlu=_nlu(i, {"filter": "overdue"}, "follow_up"))
        d.call("get_my_tasks", {"filter": "overdue"}, lead=False)
        d.answer("ans_tasks")
        d.behaviours.add("follow_up")
        d.ctxreq.add("previous_topic")
        return St(i, "get_my_tasks", {"filter": "overdue"}, {}, {"filter": "overdue"}, "ans_tasks")
    if i == "holidays":
        rg = "this_month" if st.canon["range"] == "next" else "next"
        d.user(G.FOLLOW[i][p][:1] if rg == "this_month" else G.FOLLOW[i][p][1:2], {}, nlu=_nlu(i, {"range": rg}, "follow_up"))
        d.call("get_holidays", {"range": rg}, lead=False)
        d.answer("ans_holidays")
        d.behaviours.add("follow_up")
        d.ctxreq.add("previous_topic")
        return St(i, "get_holidays", {"range": rg}, {}, {"range": rg}, "ans_holidays")
    if i == "shift":
        day = "tomorrow" if st.canon["day"] == "today" else "today"
        d.user(G.FOLLOW[i][p], {"sday": L.date_name(day, p, r)}, must=("sday",), nlu=_nlu(i, {"day": day}, "follow_up"))
        d.call("get_shift", {"day": day}, lead=False)
        d.answer("ans_shift")
        d.behaviours.add("follow_up")
        d.ctxreq.add("previous_topic")
        return St(i, "get_shift", {"day": day}, {}, {"day": day}, "ans_shift")
    if i == "attendance_missing":
        # employee confirms how they punched, then asks for the correction; the assistant asks for the reason it still needs
        if r.random() < 0.5:
            d.user(G.FOLLOW[i][p][:2], {}, nlu=_nlu(i, {}, "follow_up"))
            d.asst("ask_reason")
            rk = r.choice(L.REASON_KEYS[:3])
            d.user(ANS["reason"][p], {"reason": L.reason_text(rk, p, r)}, nlu=_nlu("attendance_correction", {"reason": rk}, "slot_answer"))
            d.asst("confirm_correction", {"date": st.surf["date"], "reason": L.reason_text(rk, p, r)})
            d.behaviours.update(["follow_up", "confirmation"])
            _confirm_tail(d, "request_attendance_correction", {"date": st.canon["date"], "reason": rk}, "done_correction")
            d.ctxreq.add("attendance_date")
            return St("attendance_correction", "request_attendance_correction", {}, {}, {}, "done_correction")
        return None
    return None


def repair(d: Dlg, st: St) -> St | None:
    """'Nahi, mera matlab parso': the employee corrects a slot; the assistant redoes the call with the fixed value."""
    r, p = d.rng, d.profile
    i = st.intent
    if i == "attendance_missing":
        new = r.choice([x for x in ["yesterday", "today", "day_after_tomorrow", "mon", "fri", "d:%d:%d" % (r.randint(1, 28), r.randint(1, 11))] if x != st.canon["date"]])
        fix, wrong = L.date_name(new, p, r), st.surf["date"]
        d.user(G.REPAIR_TMPL[p], {"fix": fix, "wrong": wrong}, nlu=_nlu(i, {"date": new}, "repair"))
        d.asst("repair_ack", {"fix": fix})
        args = _att_args(new)
        d.turns[-1]["tool_calls"] = [{"name": "get_my_attendance", "args": args}]
        d.tools.add("get_my_attendance")
        d.turns.append({"speaker": "tool", "name": "get_my_attendance", "result_fields": TOOLS["get_my_attendance"]["result"]})
        d.sk.append("T:get_my_attendance")
        d.answer("ans_attendance_day")
        d.behaviours.update(["repair", "date_reference"])
        return St(i, "get_my_attendance", args, {"date": fix}, {"date": new}, "ans_attendance_day")
    if i == "leave_balance":
        cur = st.args.get("leave_type")
        k = r.choice([x for x in _balance_kinds() if x != cur])
        fix, wrong = L.leave_name(k, p, r), L.leave_name(cur, p, r) if cur else L.leave_noun(p, r)
        d.user(G.REPAIR_TMPL[p], {"fix": fix, "wrong": wrong}, nlu=_nlu(i, {"leave_type": k}, "repair"))
        d.asst("repair_ack", {"fix": fix})
        d.turns[-1]["tool_calls"] = [{"name": "get_leave_balance", "args": {"leave_type": k}}]
        d.tools.add("get_leave_balance")
        d.turns.append({"speaker": "tool", "name": "get_leave_balance", "result_fields": TOOLS["get_leave_balance"]["result"]})
        d.sk.append("T:get_leave_balance")
        d.behaviours.add("repair")
        return _answer_balance(d, k)
    if i in ("attendance_query", "payslip"):
        cur = st.canon["period"]
        per = r.choice([x for x in (["this_month", "last_month"] + (["m:%d" % r.randint(1, 12)] if i == "payslip" else [])) if x != cur])
        fix, wrong = L.period_name(per, p, r), L.period_name(cur, p, r)
        d.user(G.REPAIR_TMPL[p], {"fix": fix, "wrong": wrong}, nlu=_nlu(i, {"period": per}, "repair"))
        d.asst("repair_ack", {"fix": fix})
        tool = "get_my_attendance" if i == "attendance_query" else "get_payslip"
        args = {"period": per} if i == "attendance_query" else _pay_args(per)
        d.turns[-1]["tool_calls"] = [{"name": tool, "args": args}]
        d.tools.add(tool)
        d.turns.append({"speaker": "tool", "name": tool, "result_fields": TOOLS[tool]["result"]})
        d.sk.append("T:" + tool)
        d.answer(st.answer_act)
        d.behaviours.update(["repair", "date_reference"])
        return St(i, tool, args, {}, {"period": per}, st.answer_act)
    return None


def interrupt(d: Dlg, st: St) -> St | None:
    """The employee talks over the assistant. The assistant's previous reply is cut short (never finished), and it
    answers the new request instead."""
    r, p = d.rng, d.profile
    if not d.turns or d.turns[-1]["speaker"] != "assistant" or not st.tool or st.answer_act.startswith("done_") or st.answer_act == "ans_attendance_day" and False:
        return None
    last = d.turns[-1]
    words = last["text"].split()
    if len(words) < 4:
        return None
    last["text"] = " ".join(words[: max(2, len(words) // 2)]) + " —"
    last["truncated"] = True
    d.behaviours.add("interruption")
    i = st.intent
    if i == "leave_balance":
        k = r.choice(_balance_kinds())
        d.user(G.INTERRUPT_TMPL[p], {"fix": L.leave_name(k, p, r) + " " + {"hinglish": "ka balance", "hindi": "का balance", "english": "balance", "roman_hindi": "ka balance"}[p]}, nlu=_nlu(i, {"leave_type": k}, "interruption"), interrupts=True)
        d.call("get_leave_balance", {"leave_type": k}, lead=False)
        return _answer_balance(d, k)
    if i in ("attendance_query", "payslip"):
        per = r.choice(["last_month", "this_month"])
        fix = L.period_name(per, p, r) + " " + {"hinglish": "ka chahiye", "hindi": "का चाहिए", "english": "instead", "roman_hindi": "ka chahiye"}[p]
        d.user(G.INTERRUPT_TMPL[p], {"fix": fix}, nlu=_nlu(i, {"period": per}, "interruption"), interrupts=True)
        tool = "get_my_attendance" if i == "attendance_query" else "get_payslip"
        args = {"period": per} if i == "attendance_query" else _pay_args(per)
        d.call(tool, args, lead=False)
        d.answer(st.answer_act)
        return St(i, tool, args, {}, {"period": per}, st.answer_act)
    # topic change: any other quick lookup
    new = r.choice(["tasks", "holidays", "shift"])
    topic_fix = {"tasks": {"hinglish": "mere tasks batao", "hindi": "मेरे tasks बताइए", "english": "tell me my tasks", "roman_hindi": "mere tasks bataiye"},
                 "holidays": {"hinglish": "agli holiday kab hai", "hindi": "अगली छुट्टी कब है", "english": "when is the next holiday", "roman_hindi": "agli chhutti kab hai"},
                 "shift": {"hinglish": "kal ki shift batao", "hindi": "कल की shift बताइए", "english": "tell me tomorrow's shift", "roman_hindi": "kal ki shift bataiye"}}[new][p]
    d.user(G.INTERRUPT_TMPL[p], {"fix": topic_fix}, nlu=_nlu(new, {}, "interruption"), interrupts=True)
    d.behaviours.add("topic_change")
    args = {"tasks": {"filter": "open"}, "holidays": {"range": "next"}, "shift": {"day": "tomorrow"}}[new]
    tool = {"tasks": "get_my_tasks", "holidays": "get_holidays", "shift": "get_shift"}[new]
    d.call(tool, args, lead=False)
    d.answer({"tasks": "ans_tasks", "holidays": "ans_holidays", "shift": "ans_shift"}[new])
    return St(new, tool, args, {}, {}, d.last_answer[0] if d.last_answer else "")


def style_request(d: Dlg, st: St) -> bool:
    """'Thoda short mein', 'simple language mein batao', 'ek baar phir', 'English mein batao'."""
    r, p = d.rng, d.profile
    if not d.last_answer:
        return False
    act, text = d.last_answer
    lookup = bool(st.tool) and not TOOLS[st.tool]["consequential"] and not st.answer_act.startswith("done_") and st.answer_act in G.ASSIST
    kind = r.choice(["shorter", "simpler", "repeat"] + (["switch_en" if p != "english" else "switch_hi"] if lookup else []))
    if kind == "shorter":
        sentences = re.split(r"(?<=[.।!?])\s+", text)
        if len(sentences) < 2:
            kind = "repeat"
        else:
            d.raw_user(tidy(expand(r.choice(G.USER_BEHAVIOUR["shorter"][p]), r)), _nlu("style", {"verbosity": "short"}, "style"), "shorter")
            d.asst("shorter")
            short = sentences[0]
            d.turns[-1]["text"] = tidy(d.turns[-1]["text"] + " " + short)
            d.behaviours.add("verbosity_short")
            d.last_answer = (act, short)
            return True
    if kind == "simpler":
        d.raw_user(tidy(expand(r.choice(G.USER_BEHAVIOUR["simpler"][p]), r)), _nlu("style", {"verbosity": "simple"}, "style"), "simpler")
        d.asst("simpler", {"simple": expand(r.choice(G.SIMPLE_EXPLAIN[p]), r)})
        d.behaviours.add("explain_differently")
        return True
    if kind == "repeat":
        d.raw_user(tidy(expand(r.choice(G.USER_BEHAVIOUR["repeat"][p]), r)), _nlu("style", {"repeat": True}, "style"), "repeat")
        d.asst("repeat", {"repeat": text})
        d.behaviours.add("repeat_request")
        return True
    # language switch: re-answer the same thing in the new language
    target = "english" if kind == "switch_en" else "hinglish"
    d.raw_user(tidy(expand(r.choice(G.USER_BEHAVIOUR[kind][p]), r)), _nlu("style", {"language": "en" if target == "english" else "hi"}, "style"), kind)
    d.profile = target
    d.switches.append(target)
    d.behaviours.add("language_switch")
    if lookup:
        # same data, new language: the switch acknowledgement carries the repeated (read-only) tool call
        d.asst(kind, {}, [{"name": st.tool, "args": st.args}], profile=target)
        d.turns.append({"speaker": "tool", "name": st.tool, "result_fields": TOOLS[st.tool]["result"]})
        d.sk.append("T:" + st.tool)
        if st.intent == "leave_balance":
            _answer_balance(d, st.args.get("leave_type"))
        else:
            d.answer(st.answer_act, st.surf if st.surf else None)
    else:
        d.asst(kind, {}, profile=target)
    return True


def closing(d: Dlg) -> None:
    r, p = d.rng, d.profile
    x = r.random()
    if x < 0.55:
        d.raw_user(tidy(expand(r.choice(G.USER_BEHAVIOUR["thanks"][p]), r)), _nlu("thanks", {}, "closing"), "thanks")
        d.asst("welcome" if r.random() < 0.6 else "closing")
    else:
        d.raw_user(tidy(expand(r.choice(G.USER_BEHAVIOUR["bye"][p]), r)), _nlu("bye", {}, "closing"), "bye")
        d.asst("closing")
    d.behaviours.add("closing")


def silence_moment(d: Dlg) -> None:
    """After a question the employee is quiet for a while; the assistant waits, then checks in once and does not hang up."""
    r = d.rng
    d.raw_user("", None, "silence", event="silence")
    d.asst("wait_silence" if r.random() < 0.6 else "silence_checkin")
    d.behaviours.add("silence")


def unclear_exchange(d: Dlg, intent_after: str | None = None) -> None:
    """Heavy ASR damage: the assistant says what it didn't catch (never guesses a consequential action)."""
    d.asst("unclear")
    d.behaviours.add("clarification")
