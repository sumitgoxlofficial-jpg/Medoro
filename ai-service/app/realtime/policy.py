"""Dialogue policy: what to do and say next. Mirrors the behaviour the dataset teaches (voice-engine/data_engine/flows.py).

Rules the code enforces whatever any model says:
  * data comes only from tool results (placeholders {{field}} are filled by render.fill_fields; digits are never invented)
  * a tool that changes data runs only after the employee said yes to a confirmation question about exactly that action
  * the employee's identity is never an argument: tools act on the signed-in employee
  * the assistant never approves, decides or promises an outcome; it files requests that people decide
  * other people's data, team approvals and recruitment are declined or redirected honestly
"""
from __future__ import annotations

import random
import re
from typing import Awaitable, Callable, Protocol

from . import phrases
from .memory import Memory, Pending, Topic
from .nlu import Understanding, spoken_date

ANSWER_ACT = {
    "leave_status": "ans_leave_status", "attendance_missing": "ans_attendance_missing", "attendance_query": "ans_attendance_month", "payslip": "ans_payslip",
    "tasks": "ans_tasks", "holidays": "ans_holidays", "shift": "ans_shift", "policy": "ans_policy", "kpi": "ans_kpi", "courses": "ans_courses",
}
TICKET = {"login": ("IT & access", "Cannot log in to HRMS", "Employee reports they cannot log in and gave the error they see."),
          "profile": ("IT & access", "Cannot open profile", "Employee reports their profile does not open."),
          "upload": ("Documents", "Document upload failing", "Employee reports document upload fails."),
          "issue": ("Other", "Employee wants to raise an issue", "Employee asked to raise an issue with HR."),
          "concern": ("Other", "Workplace concern, HR to contact employee", "Employee raised a workplace concern and asked HR to contact them.")}
FOLLOW_OK = {"leave_balance", "attendance_query", "payslip", "tasks", "holidays", "shift"}
LOOKUPS = {"leave_balance", "leave_status", "attendance_missing", "attendance_query", "payslip", "tasks", "holidays", "shift", "policy", "kpi", "courses"}


class IO(Protocol):
    rng: random.Random
    async def say(self, act: str, result: dict | None = None, **slots: str) -> str: ...
    async def say_text(self, text: str) -> str: ...
    async def tool(self, name: str, args: dict) -> dict: ...


class ToolFailed(Exception):
    pass


def att_args(date: str | None, period: str | None = None) -> dict:
    if period in ("this_month", "last_month", "today", "yesterday"):
        return {"period": period}
    if date in ("today", "yesterday"):
        return {"period": date}
    if date:
        return {"period": "date", "date": date}
    return {"period": "today"}


def pay_args(period: str | None) -> dict:
    if period in (None, "this_month"):
        return {"month": "this_month"}
    if period == "last_month":
        return {"month": "last_month"}
    if period.startswith("m:"):
        names = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
        return {"month": "named", "month_name": names[int(period[2:]) - 1]}
    return {"month": "this_month"}


class Policy:
    def __init__(self, llm=None):
        self.llm = llm

    # ───────────────────────────────────────────────────────────────────────────────────────────────────────────
    async def respond(self, u: Understanding, m: Memory, io: IO) -> None:
        m.add("employee", u.text)
        try:
            await self._respond(u, m, io)
        except ToolFailed:
            m.clear_pending()
            await io.say("not_available")

    async def _respond(self, u: Understanding, m: Memory, io: IO) -> None:
        # language follows the employee unless they pinned one
        # ── pending confirmation
        if u.act == "confirm" and m.pending:
            return await self._confirmed(u, m, io)
        if m.pending and m.awaiting == "confirm" and u.act != "confirm":
            m.clear_pending()   # they moved on: drop the unconfirmed action, never run it later
        if u.act == "confirm" and not m.pending and (m.pending_intent or m.awaiting == "offer_correction"):
            m.clear_pending()                       # they backed out of a half-filled request
            return await io.say("abort_action")
        if u.act == "silence":
            return
        if u.act == "style":
            return await self._style(u, m, io)
        if u.act == "closing":
            m.clear_pending()
            if u.intent == "thanks":
                return await io.say("welcome" if io.rng.random() < 0.6 else "closing")
            return await io.say("closing")
        if u.act == "feeling":
            return await io.say(u.intent)          # feeling_stress / sad / tired / angry / happy: a human reply, the pending question stays open
        if u.act == "greeting":
            if re.search(r"kaise|how are|kaisi|din kaisa|mausam", u.text.lower()):
                return await io.say("smalltalk_reply")
            return await io.say("greet")
        # ── answer to a clarifying question
        if u.act == "slot_answer" and m.pending_intent:
            m.collect.update({k: v for k, v in u.slots.items()})
            m.collect.setdefault("_surf", {}).update(u.surfaces)
            if m.pending_intent in LOOKUPS:       # the missing detail of a lookup (which date / month / policy)
                intent, slots, surf = m.pending_intent, {k: v for k, v in m.collect.items() if k != "_surf"}, m.collect.get("_surf", {})
                m.awaiting, m.pending_intent, m.collect = None, None, {}
                return await self._lookup(intent, slots, surf, m, io, lead=True)
            return await self._continue(m.pending_intent, m, io)
        if u.intent == "unknown":
            if self.llm is not None:
                if await self.llm.respond(u, m, io):
                    return
            m.awaiting = None
            return await io.say("unclear")
        # ── merge with the previous topic for elliptical follow-ups / repairs
        intent, slots, surf = u.intent, dict(u.slots), dict(u.surfaces)
        if u.act in ("follow_up", "repair") and m.topic and m.topic.intent == intent and intent in LOOKUPS | {"attendance_correction"}:
            merged = {**m.topic.slots, **slots}
            if intent == "leave_balance" and "leave_type" not in slots:
                merged.pop("leave_type", None)
            slots = merged
        m.clear_pending()
        await self._start(intent, slots, surf, u, m, io)

    # ───────────────────────────────────────────────────────────────────────────────────────────────────────────
    async def _start(self, intent: str, slots: dict, surf: dict, u: Understanding, m: Memory, io: IO) -> None:
        if u.act == "repair":
            fix = next(iter(surf.values()), "") or next((str(v) for v in slots.values() if isinstance(v, str)), "")
            if fix and intent in LOOKUPS:
                await io.say("repair_ack", fix=fix)
                return await self._lookup(intent, slots, surf, m, io, lead=False)
        if intent in LOOKUPS:
            return await self._lookup(intent, slots, surf, m, io, lead=True, follow=u.act == "follow_up")
        if intent == "others_data":
            return await io.say("refuse_others")
        if intent == "manager_team":
            return await io.say_text(phrases.pick(phrases.REDIRECT, m.lang, io.rng))
        if intent == "recruit":
            return await io.say_text(phrases.pick(phrases.RECRUIT, m.lang, io.rng))
        if intent == "identity":
            return await io.say("identity_privacy" if re.search(r"record|store|save|सेव|रिकॉर्ड", u.text.lower()) else "identity_ai")
        if intent == "smalltalk":
            return await io.say("greet")
        if intent in ("leave_apply", "attendance_correction", "leave_cancel", "ticket", "complaint"):
            m.pending_intent = intent
            m.collect = {k: v for k, v in slots.items()}
            m.collect["_surf"] = dict(surf)
            return await self._continue(intent, m, io)
        await io.say("unclear")

    async def _lookup(self, intent: str, slots: dict, surf: dict, m: Memory, io: IO, lead: bool, follow: bool = False) -> None:
        tool, args = "", {}
        if intent == "leave_balance":
            tool, args = "get_leave_balance", ({"leave_type": slots["leave_type"]} if slots.get("leave_type") in ("casual", "sick", "privilege", "comp") else {})
        elif intent == "leave_status":
            tool, args = "get_leave_status", {"which": slots.get("which", "last")}
        elif intent == "attendance_missing":
            if not slots.get("date") and not slots.get("period"):
                m.pending_intent, m.awaiting, m.collect = "attendance_missing", "date", {}
                return await io.say("ask_date")
            tool, args = "get_my_attendance", att_args(slots.get("date"))
        elif intent == "attendance_query":
            if not slots.get("period"):
                m.pending_intent, m.awaiting, m.collect = "attendance_query", "period", {}
                return await io.say("ask_period")
            tool, args = "get_my_attendance", att_args(slots.get("date"), slots.get("period"))
        elif intent == "payslip":
            tool, args = "get_payslip", pay_args(slots.get("period"))
        elif intent == "tasks":
            tool, args = "get_my_tasks", {"filter": slots.get("filter", "open")}
        elif intent == "holidays":
            tool, args = "get_holidays", {"range": slots.get("range", "next")}
        elif intent == "shift":
            tool, args = "get_shift", {"day": "tomorrow" if slots.get("day") == "tomorrow" else "today"}
        elif intent == "policy":
            if not slots.get("topic"):
                m.pending_intent, m.awaiting, m.collect = "policy", "topic", {}
                return await io.say("ask_topic_unclear")
            tool, args = "search_policy", {"topic": slots["topic"]}
        elif intent == "kpi":
            tool = "get_my_kpis"
        elif intent == "courses":
            tool = "get_my_courses"
        m.awaiting, m.pending_intent = None, None
        if lead and not follow and io.rng.random() < 0.9:
            await io.say("checking")
        res = await io.tool(tool, args)
        m.facts[tool] = res
        if intent == "leave_balance":
            k = args.get("leave_type")
            if k:
                text = await io.say("ans_leave_balance_one", res, leave=surf.get("leave_type") or k, leave_field=f"{k}_left")
            else:
                text = await io.say("ans_leave_balance_all", res)
            act = "ans_leave_balance_one" if k else "ans_leave_balance_all"
        elif intent == "attendance_missing":
            text, act = await io.say("ans_attendance_missing", res), "ans_attendance_missing"
        elif intent == "attendance_query" and args.get("period") in ("today", "yesterday", "date"):
            text, act = await io.say("ans_attendance_day", res), "ans_attendance_day"
        else:
            act = ANSWER_ACT[intent]
            text = await io.say(act, res)
        m.topic = Topic(intent, dict(slots), dict(surf), tool, args, act)
        m.last_answer = (act, text)
        if intent == "attendance_missing" and slots.get("date"):
            m.awaiting = "offer_correction"      # the reply offered to raise a correction: the next yes means that

    # ── multi-step requests: ask only for what is missing, then confirm
    async def _continue(self, intent: str, m: Memory, io: IO) -> None:
        c = m.collect
        surf = c.get("_surf", {})
        if intent == "leave_apply":
            if not c.get("leave_type"):
                m.awaiting = "leave_type"; return await io.say("ask_leave_type")
            if not c.get("from_day"):
                m.awaiting = "date"; return await io.say("ask_date")
            if not c.get("reason") and "reason" not in c and "reason" not in m.asked:
                m.asked.add("reason"); m.awaiting = "reason"; return await io.say("ask_reason")
            args = {"leave_type": c["leave_type"], "from_day": c["from_day"]}
            if c.get("to_day") and not c.get("single_day"):
                args["to_day"] = c["to_day"]
            if c.get("reason"):
                args["reason"] = c["reason"]
            if c.get("half_day"):
                args["half_day"] = True
            cs = {"leave": surf.get("leave_type", c["leave_type"]), "from": surf.get("from_day") or surf.get("date") or spoken_date(c["from_day"], m.lang)}
            if "to_day" in args:
                cs["to"] = surf.get("to_day") or spoken_date(args["to_day"], m.lang)
            if c.get("reason"):
                cs["reason"] = surf.get("reason", c["reason"])
            return await self._ask_confirm(m, io, Pending("leave_apply", "apply_leave", args, surf, "confirm_apply_leave", cs, "done_apply_leave"))
        if intent == "attendance_correction":
            date = c.get("date")
            if not date:
                m.awaiting = "date"; return await io.say("ask_date")
            if not c.get("reason") and "reason" not in c and "reason" not in m.asked:
                m.asked.add("reason"); m.awaiting = "reason"; return await io.say("ask_reason")
            args = {"date": date, "reason": c.get("reason", "personal")}
            cs = {"date": surf.get("date") or spoken_date(date, m.lang)}
            if c.get("reason"):
                cs["reason"] = surf.get("reason", c["reason"])
            return await self._ask_confirm(m, io, Pending("attendance_correction", "request_attendance_correction", args, surf, "confirm_correction", cs, "done_correction"))
        if intent == "leave_cancel":
            if not c.get("which"):
                m.awaiting = "which"; return await io.say("ask_which_leave")
            word = {"last": "last", "pending": "pending", "upcoming": "upcoming"}[c["which"]]
            return await self._ask_confirm(m, io, Pending("leave_cancel", "cancel_leave", {"which": c["which"]}, surf, "confirm_cancel", {"which": word}, "done_cancel"))
        if intent in ("ticket", "complaint"):
            kind = "concern" if intent == "complaint" else c.get("kind", "issue")
            if not c.get("detail"):
                m.awaiting = "ticket_detail"
                return await io.say("empathy_collect" if intent == "complaint" else "ask_ticket_detail")
            cat, subj, body = TICKET[kind]
            pend = Pending(intent, "raise_ticket", {"category": cat, "subject": subj, "body": body}, surf, "escalate_hr" if intent == "complaint" else "confirm_ticket", {}, "done_ticket")
            return await self._ask_confirm(m, io, pend)

    async def _ask_confirm(self, m: Memory, io: IO, p: Pending) -> None:
        m.pending, m.awaiting, m.pending_intent, m.collect = p, "confirm", None, {}
        await io.say(p.confirm_act, **p.confirm_slots)

    async def _confirmed(self, u: Understanding, m: Memory, io: IO) -> None:
        p = m.pending
        assert p is not None
        m.clear_pending()
        if u.confirm == "yes":
            res = await io.tool(p.tool, p.args, confirmed=True)  # type: ignore[call-arg]
            m.facts[p.tool] = res
            text = await io.say(p.done_act, res)
            m.last_answer = (p.done_act, text)
        elif u.confirm == "later":
            await io.say("later")
        else:
            await io.say("abort_action")

    async def _style(self, u: Understanding, m: Memory, io: IO) -> None:
        s = u.style
        if s == "en":
            m.lang, m.lang_pinned = "english", True
            return await self._redo(m, io, "switch_en")
        if s == "hi":
            m.lang, m.lang_pinned = "hinglish", True
            return await self._redo(m, io, "switch_hi")
        if not m.last_answer:
            return await io.say("unclear")
        act, text = m.last_answer
        if s == "short":
            m.verbosity = "short"
            first = re.split(r"(?<=[.।!?])\s+", text)[0]
            await io.say("shorter")
            if first and first != text:
                await io.say_text(first)
            return
        if s == "simple":
            return await io.say_text(phrases.say("simpler", m.lang, io.rng, simple=phrases.pick(phrases.SIMPLE, m.lang, io.rng)))
        if s == "repeat":
            return await io.say_text(phrases.say("repeat", m.lang, io.rng, repeat=text))

    async def _redo(self, m: Memory, io: IO, ack: str) -> None:
        """After a language switch, say the last (read-only) answer again in the new language."""
        t = m.topic
        if t and t.intent in LOOKUPS and t.tool:
            await io.say(ack)
            return await self._lookup(t.intent, t.slots, t.surfaces, m, io, lead=False)
        await io.say(ack)
