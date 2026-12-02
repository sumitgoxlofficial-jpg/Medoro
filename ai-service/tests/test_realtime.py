"""Realtime engine tests: protocol, auth, streaming, tools, follow-ups, confirmation, barge-in, silence.

ASR, TTS and VAD models are replaced by test doubles (no model is downloaded or run here); everything else is the real
code: endpointing on real PCM frames, the session state machine, generation ids and cancellation, the NLU and policy.
"""
import json
import re
import signal
import struct
import time

import numpy as np
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.realtime import ticket as T
from app.realtime.asr import ScriptedASR
from app.realtime.config import Settings
from app.realtime.server import Engine, build_router
from app.realtime.tts_stream import FakeTTS
from app.realtime.vad import EnergyVAD

TOKEN = "t" * 32
SPEECH = (np.random.default_rng(1).normal(0, 6000, 512)).astype("<i2").tobytes()
QUIET = bytes(1024)


def make(lines, tts=None, **kw):
    kw.setdefault("load_profile", False)
    kw.setdefault("open_hello", False)          # the older tests count messages; the greeting has its own tests below
    s = Settings(**kw)
    eng = Engine(ScriptedASR(lines), tts or FakeTTS(), TOKEN, s, vad_factory=EnergyVAD)
    app = FastAPI()
    app.include_router(build_router(eng))
    return eng, TestClient(app)


def ticket(exp_in=60, nonce=None, token=TOKEN):
    key = T.derive_key(token)
    return T.sign(key, {"sub": "x" * 12, "name": "Asha", "lang": "hinglish", "exp": time.time() + exp_in, "nonce": nonce or T._b64(np.random.bytes(9))})


@pytest.fixture(autouse=True)
def watchdog():
    signal.signal(signal.SIGALRM, lambda *_: (_ for _ in ()).throw(TimeoutError("test hung")))
    signal.alarm(25)
    yield
    signal.alarm(0)


def utter(ws, speech_frames=20, quiet_frames=26):
    for _ in range(speech_frames):
        ws.send_bytes(SPEECH)
    for _ in range(quiet_frames):
        ws.send_bytes(QUIET)


def collect(ws, until, tools=None, limit=400):
    """Reads messages until `until(msg)`; answers tool requests from `tools` {name: data}. Returns every message."""
    seen = []
    for _ in range(limit):
        m = ws.receive()
        if m.get("bytes") is not None:
            a = {"type": "audio", "gen": struct.unpack("<4sIHH", m["bytes"][:12])[1], "n": len(m["bytes"]) - 12}
            seen.append(a)
            if until(a):
                return seen
            continue
        msg = json.loads(m["text"])
        seen.append(msg)
        if msg["type"] == "tool_request":
            data = (tools or {}).get(msg["name"], {})
            ws.send_text(json.dumps({"type": "tool_result", "id": msg["id"], "ok": bool(data), "data": data}))
        if until(msg):
            return seen
    raise AssertionError("did not see expected message; got " + str([s["type"] for s in seen][-12:]))


def open_ws(client):
    ws = client.websocket_connect("/realtime")
    ws = ws.__enter__()
    ws.send_text(json.dumps({"type": "hello", "ticket": ticket()}))
    assert json.loads(ws.receive_text())["type"] == "ready"
    return ws


def test_rejects_bad_ticket_and_replay():
    _, c = make([])
    with c.websocket_connect("/realtime") as ws:
        ws.send_text(json.dumps({"type": "hello", "ticket": "garbage"}))
        assert json.loads(ws.receive_text())["code"] == "unauthorised"
    t = ticket()
    with c.websocket_connect("/realtime") as ws:
        ws.send_text(json.dumps({"type": "hello", "ticket": t}))
        assert json.loads(ws.receive_text())["type"] == "ready"
    with c.websocket_connect("/realtime") as ws:
        ws.send_text(json.dumps({"type": "hello", "ticket": t}))     # same ticket again
        assert json.loads(ws.receive_text())["code"] == "unauthorised"
    with c.websocket_connect("/realtime") as ws:
        ws.send_text(json.dumps({"type": "hello", "ticket": ticket(exp_in=-5)}))
        assert json.loads(ws.receive_text())["code"] == "unauthorised"
    with c.websocket_connect("/realtime") as ws:
        ws.send_text(json.dumps({"type": "hello", "ticket": ticket(token="u" * 32)}))   # signed with another key
        assert json.loads(ws.receive_text())["code"] == "unauthorised"


def test_session_limit():
    eng, c = make([], max_sessions=1)
    ws1 = open_ws(c)
    with c.websocket_connect("/realtime") as ws2:
        ws2.send_text(json.dumps({"type": "hello", "ticket": ticket()}))
        assert json.loads(ws2.receive_text())["code"] == "busy"
    ws1.__exit__(None, None, None)


def test_voice_turn_tool_and_streamed_answer():
    _, c = make(["Mera leave balance check karna"])
    ws = open_ws(c)
    utter(ws)
    msgs = collect(ws, lambda m: m["type"] == "metrics", {"get_leave_balance": {"casual_left": 4, "sick_left": 7, "privilege_left": 12, "comp_left": 0, "pending_days": 0}})
    types = [m["type"] for m in msgs]
    assert "transcript" in types and "tool_request" in types and "audio" in types
    tr = next(m for m in msgs if m["type"] == "tool_request")
    assert tr["name"] == "get_leave_balance" and tr["args"] == {}
    said = " ".join(m["text"] for m in msgs if m["type"] == "assistant_text")
    assert "4" in said and "7" in said and "12" in said and "{{" not in said      # filled from the tool result only
    assert [m for m in msgs if m["type"] == "state" and m["state"] == "speaking"]
    ws.__exit__(None, None, None)


def test_follow_up_keeps_topic():
    _, c = make(["Mera leave balance check karna", "Aur sick leave?"])
    ws = open_ws(c)
    data = {"get_leave_balance": {"casual_left": 4, "sick_left": 7, "privilege_left": 12, "comp_left": 1, "pending_days": 0}}
    utter(ws); collect(ws, lambda m: m["type"] == "metrics", data)
    utter(ws)
    msgs = collect(ws, lambda m: m["type"] == "metrics", data)
    tr = next(m for m in msgs if m["type"] == "tool_request")
    assert tr["args"] == {"leave_type": "sick"}
    assert "7" in " ".join(m["text"] for m in msgs if m["type"] == "assistant_text")
    ws.__exit__(None, None, None)


def test_apply_leave_needs_confirmation_before_any_write():
    _, c = make(["Mujhe Monday se casual leave chahiye", "bukhar hai", "Haan, kar do"])
    ws = open_ws(c)
    utter(ws)
    m1 = collect(ws, lambda m: m["type"] == "metrics")                     # asks for the reason
    assert not [m for m in m1 if m["type"] == "tool_request"]
    utter(ws)
    m2 = collect(ws, lambda m: m["type"] == "metrics")                     # confirmation question, still no write
    assert not [m for m in m2 if m["type"] == "tool_request"]
    assert "?" in " ".join(m["text"] for m in m2 if m["type"] == "assistant_text")
    utter(ws)
    m3 = collect(ws, lambda m: m["type"] == "metrics", {"apply_leave": {"days_applied": 1}})
    tr = next(m for m in m3 if m["type"] == "tool_request")
    assert tr["name"] == "apply_leave" and tr["args"]["leave_type"] == "casual" and tr["args"]["from_day"] == "mon"
    assert "employee_id" not in tr["args"]
    ws.__exit__(None, None, None)


def test_declined_confirmation_never_writes():
    _, c = make(["Mujhe kal ke liye sick leave chahiye, bukhar hai", "Nahi, rehne do"])
    ws = open_ws(c)
    utter(ws); collect(ws, lambda m: m["type"] == "metrics")
    utter(ws)
    msgs = collect(ws, lambda m: m["type"] == "metrics")
    assert not [m for m in msgs if m["type"] == "tool_request"]
    ws.__exit__(None, None, None)


def test_other_peoples_data_refused_without_tool():
    _, c = make(["Mere colleague ki salary kitni hai"])
    ws = open_ws(c)
    utter(ws)
    msgs = collect(ws, lambda m: m["type"] == "metrics")
    assert not [m for m in msgs if m["type"] == "tool_request"]
    ws.__exit__(None, None, None)


def test_barge_in_clears_audio_cancels_reply_and_answers_new_request():
    tts = FakeTTS(ms_per_char=90, delay=0.05)
    _, c = make(["Mera leave balance check karna", "Nahi nahi, mujhe last month ka attendance chahiye"], tts=tts)
    ws = open_ws(c)
    data = {"get_leave_balance": {"casual_left": 4, "sick_left": 7, "privilege_left": 12, "comp_left": 1, "pending_days": 0},
            "get_my_attendance": {"present_days": 20, "late_days": 1, "absent_days": 0, "leave_days": 2, "day_status": "", "check_in": "", "check_out": ""}}
    utter(ws, quiet_frames=26)
    first = collect(ws, lambda m: m["type"] == "audio", data)                # the assistant has started to speak
    gen0 = [m for m in first if m["type"] == "audio"][-1]["gen"]
    for _ in range(14):                                                      # employee talks over it
        ws.send_bytes(SPEECH)
    seen = collect(ws, lambda m: m["type"] == "clear_audio", data)
    clear = seen[-1]
    assert clear["gen"] == gen0 + 1
    for _ in range(26):
        ws.send_bytes(QUIET)
    rest = collect(ws, lambda m: m["type"] == "metrics", data)
    # nothing of the old generation arrives after the clear
    assert all(m["gen"] > gen0 for m in rest if m["type"] == "audio")
    tr = [m for m in rest if m["type"] == "tool_request"]
    assert tr and tr[-1]["name"] == "get_my_attendance" and tr[-1]["args"] == {"period": "last_month"}
    ws.__exit__(None, None, None)


def test_client_barge_in_hint_interrupts_immediately():
    tts = FakeTTS(ms_per_char=90, delay=0.05)
    _, c = make(["Mera leave balance check karna"], tts=tts)
    ws = open_ws(c)
    utter(ws)
    msgs = collect(ws, lambda m: m["type"] == "audio", {"get_leave_balance": {"casual_left": 4, "sick_left": 7, "privilege_left": 12, "comp_left": 1, "pending_days": 0}})
    ws.send_text(json.dumps({"type": "barge_in", "played_ms": 300}))
    seen = collect(ws, lambda m: m["type"] == "clear_audio")
    assert seen[-1]["source"] == "client_vad"
    ws.__exit__(None, None, None)


def test_typed_text_and_silence_events_and_garbage_messages():
    _, c = make([])
    ws = open_ws(c)
    ws.send_text("not json")
    ws.send_text(json.dumps([1, 2]))
    ws.send_text(json.dumps({"type": "text", "text": "hello medoro"}))
    msgs = collect(ws, lambda m: m["type"] == "metrics")
    assert any(m["type"] == "assistant_text" for m in msgs)
    ws.send_text(json.dumps({"type": "end"}))
    ws.__exit__(None, None, None)


def test_silence_checkin_once_and_no_hangup():
    _, c = make([], silence_checkin_s=1, idle_close_s=60)
    ws = open_ws(c)
    msgs = collect(ws, lambda m: m["type"] == "assistant_text")
    assert msgs[-1]["type"] == "assistant_text"
    ws.__exit__(None, None, None)


def test_tool_schema_copies_are_identical():
    import pathlib
    root = pathlib.Path(__file__).resolve().parents[2]
    a = (root / "voice-engine" / "schema" / "tools.json").read_text("utf-8")
    b = (root / "ai-service" / "app" / "realtime" / "data" / "tools.json").read_text("utf-8")
    assert json.loads(a) == json.loads(b), "copy voice-engine/schema/tools.json to ai-service/app/realtime/data/tools.json"


# ───────────────────────── local LLM guardrails ─────────────────────────
import asyncio

from app.realtime.llm import LocalLLM
from app.realtime.memory import Memory
from app.realtime.nlu import Understanding
from app.realtime.policy import ToolFailed


class _IO:
    def __init__(self, data=None):
        self.said, self.calls, self.data, self.rng = [], [], data or {}, __import__("random").Random(0)

    async def say_text(self, t):
        self.said.append(t); return t

    async def tool(self, name, args, confirmed=False):
        self.calls.append((name, args)); return self.data


def _llm(*replies):
    it = iter(replies)

    async def stream(_msgs):
        yield next(it)
    return LocalLLM(stream)


def _run(llm, io):
    return asyncio.run(llm.respond(Understanding(text="x"), Memory(), io))


def test_llm_tool_then_reply_fills_values_from_the_tool_only():
    io = _IO({"casual_left": 4})
    ok = _run(_llm('Dekhti hoon.\n<tool_call>{"name":"get_leave_balance","arguments":{"leave_type":"casual"}}</tool_call>', "Aapke paas {{casual_left}} casual leave bachi hain."), io)
    assert ok and io.calls == [("get_leave_balance", {"leave_type": "casual"})] and io.said == ["Aapke paas 4 casual leave bachi hain."]


def test_llm_cannot_write_invent_numbers_or_leak_links():
    io = _IO()
    assert not _run(_llm('<tool_call>{"name":"apply_leave","arguments":{"leave_type":"casual","from_day":"tomorrow"}}</tool_call>'), io) and not io.calls
    assert not _run(_llm("Aapke paas 9 leaves hain."), io) and not io.said
    assert not _run(_llm("Dekhiye https://evil.example"), io) and not io.said
    assert not _run(_llm("Aapke paas {{casual_left}} leaves hain."), io) and not io.said                # placeholder with no tool result
    assert not _run(_llm('<tool_call>{"name":"get_leave_balance","arguments":{"employee_id":"e1"}}</tool_call>'), io) and not io.calls
    assert not _run(LocalLLM(lambda _m: (_ for _ in ()).throw(RuntimeError("ollama down"))), io)         # unreachable model -> rules answer


# ───────────────────────── regressions found by the held-out evaluation ─────────────────────────
from app.realtime import nlu as _nlu


def test_thanks_after_a_confirmation_question_is_not_a_yes():
    ctx = _nlu.Ctx(awaiting="confirm")
    for t in ("Okay, thanks", "Thank you so much", "theek hai, shukriya", "okay bye"):
        u = _nlu.parse(t, ctx)
        assert u.confirm != "yes", t
    for t in ("Haan, kar do", "yes please", "ji haan", "okay kar do"):
        assert _nlu.parse(t, ctx).confirm == "yes", t


def test_late_absent_phrasing_without_the_word_attendance():
    for t in ("kitne din late aaya main is mahine", "How many days was I late last month", "मैं कितने दिन late आया इस महीने"):
        assert _nlu.parse(t).intent == "attendance_query", t


def test_repair_naming_only_a_leave_type_keeps_the_balance_topic():
    u = _nlu.parse("Wait, comp-off chahiye", _nlu.Ctx(intent="leave_balance"))
    assert u.intent == "leave_balance" and u.act == "repair" and u.slots == {"leave_type": "comp"}


def test_bare_yes_when_asked_for_a_reason_means_no_reason_and_the_write_still_needs_its_own_confirmation():
    _, c = make(["Mujhe kal sick leave chahiye", "haan", "Haan, kar do"])
    ws = open_ws(c)
    utter(ws); m1 = collect(ws, lambda m: m["type"] == "metrics")
    utter(ws); m2 = collect(ws, lambda m: m["type"] == "metrics")
    assert not [m for m in m1 + m2 if m["type"] == "tool_request"]          # "haan" to the reason question wrote nothing
    utter(ws); m3 = collect(ws, lambda m: m["type"] == "metrics", {"apply_leave": {"days_applied": 1}})
    tr = next(m for m in m3 if m["type"] == "tool_request")
    assert tr["name"] == "apply_leave" and "reason" not in tr["args"]
    ws.__exit__(None, None, None)


def test_free_text_problem_description_is_the_answer_not_a_new_request():
    _, c = make(["Yaar login nahi ho raha", "It says invalid credentials even with the right password", "Haan kar do"])
    ws = open_ws(c)
    utter(ws); collect(ws, lambda m: m["type"] == "metrics")
    utter(ws); m2 = collect(ws, lambda m: m["type"] == "metrics")
    assert "?" in " ".join(m["text"] for m in m2 if m["type"] == "assistant_text")       # now asks to raise the ticket
    utter(ws); m3 = collect(ws, lambda m: m["type"] == "metrics", {"raise_ticket": {"ticket_code": "HR-0007"}})
    assert next(m for m in m3 if m["type"] == "tool_request")["name"] == "raise_ticket"
    ws.__exit__(None, None, None)


def test_reason_is_free_text_and_backing_out_cancels():
    c = _nlu.Ctx(awaiting="reason", pending_intent="attendance_correction")
    u = _nlu.parse("a medical appointment", c)
    assert u.act == "slot_answer" and u.slots["reason"] == "fever"
    assert _nlu.parse("No, leave it", c).confirm == "no"
    assert _nlu.parse("May 2 please", _nlu.Ctx(awaiting="date", pending_intent="attendance_missing")).slots["date"] == "d:2:5"


def test_yes_to_the_correction_offer_starts_the_correction_not_a_new_query():
    _, c = make(["Kal ka attendance missing hai", "Yes, I punched in in the morning"])
    ws = open_ws(c)
    utter(ws); m1 = collect(ws, lambda m: m["type"] == "metrics", {"get_my_attendance": {"day_status": "absent", "check_in": "not recorded", "check_out": "not recorded", "present_days": 0, "late_days": 0, "absent_days": 0, "leave_days": 0}})
    assert next(m for m in m1 if m["type"] == "tool_request")["args"] == {"period": "yesterday"}
    utter(ws); m2 = collect(ws, lambda m: m["type"] == "metrics")
    assert not [m for m in m2 if m["type"] == "tool_request"]                     # still nothing written, no new lookup
    assert "?" in " ".join(m["text"] for m in m2 if m["type"] == "assistant_text")   # it asks for the reason / confirmation
    ws.__exit__(None, None, None)


def test_dates_are_spoken_never_as_internal_symbols():
    assert _nlu.spoken_date("d:19:8", "english") == "19 August"
    assert _nlu.spoken_date("d:2:12", "hindi") == "2 दिसंबर"
    assert _nlu.spoken_date("next_mon", "english") == "next Monday"
    assert _nlu.spoken_date("tomorrow", "hinglish") == "kal"


def test_more_ways_to_ask_for_tasks_and_no_false_identity_from_bhai():
    for t in ("What's on my to-do list today?", "Read out my task list please", "Which of my tasks have slipped past their deadline", "How many items are open against my name", "कौन-कौन से काम चल रहे हैं मेरे ऊपर"):
        assert _nlu.parse(t).intent == "tasks", t
    assert _nlu.parse("Bhai, how is my performance looking, can you check my KPIs?").intent == "kpi"
    assert _nlu.parse("what is our holiday policy").intent == "policy"
    assert _nlu.parse("Are you a bot?").intent == "identity"


def test_additional_phrasings_for_apply_attendance_and_salary():
    assert _nlu.parse("sick ka application bhejna hai agle Saturday ke liye").intent == "leave_apply"
    assert _nlu.parse("I'll be away on Friday, please put in casual leave").intent == "leave_apply"
    assert _nlu.parse("is month main kitne din office aaya, hisaab de do").intent == "attendance_query"
    assert _nlu.parse("mere account mein August ka paisa kab tak aayega").intent == "payslip"
    assert _nlu.parse("leave status batao").intent == "leave_status"


def test_asr_spacing_variants_still_understood():
    for t in ("what's on my to do list today", "What's a My To Do List Today?"):
        assert _nlu.parse(t).intent == "tasks", t


# ───────────────────────── streaming LLM + noise barge-in regressions ─────────────────────────
def _chunks(*parts, closed=None):
    async def stream(_msgs):
        try:
            for p in parts:
                yield p
                await asyncio.sleep(0)
        finally:
            if closed is not None:
                closed.append(True)
    return LocalLLM(stream)


def test_llm_speaks_the_first_sentence_before_the_stream_has_finished():
    seen = []

    class IO(_IO):
        async def say_text(self, t):
            seen.append((t, progress[0])); return await super().say_text(t)

    progress = [0]

    async def stream(_msgs):
        for i, p in enumerate(["Haan ji, batao. ", "Main ", "dekh ", "leti hoon. ", "Ek second."]):
            progress[0] = i
            yield p
            await asyncio.sleep(0)
    io = IO()
    assert asyncio.run(LocalLLM(stream).respond(Understanding(text="x"), Memory(), io))
    assert io.said == ["Haan ji, batao.", "Main dekh leti hoon.", "Ek second."]
    assert seen[0][1] < 4, "first sentence must be spoken while the model is still producing text"


def test_llm_stops_at_a_bad_sentence_but_keeps_what_was_already_validated_and_spoken():
    io = _IO()
    ok = asyncio.run(_chunks("Haan ji, batao. ", "Aapke paas 9 leaves hain. ", "Aur kuch?").respond(Understanding(text="x"), Memory(), io))
    assert ok is True and io.said == ["Haan ji, batao."]       # True: words were spoken, so the rules must not speak over them


def test_llm_cancel_closes_the_model_stream():
    closed = []
    llm = _chunks("Haan ji batao. ", "Bolo ", "ji. ", "Aur. ", closed=closed)

    class Boom(_IO):
        async def say_text(self, t):
            raise asyncio.CancelledError()
    with pytest.raises(asyncio.CancelledError):
        asyncio.run(llm.respond(Understanding(text="x"), Memory(), Boom()))
    assert closed == [True]


def test_noise_barge_in_does_not_leave_the_call_stuck_in_interrupted():
    _, c = make(["mera leave balance kitna hai", ""], FakeTTS(ms_per_char=90))
    ws = open_ws(c)
    utter(ws)
    collect(ws, lambda m: m.get("type") == "state" and m.get("state") == "speaking", tools={"get_leave_balance": {"casual_left": 4, "sick_left": 2}})
    for _ in range(8):
        ws.send_bytes(SPEECH)                         # a cough over the reply
    collect(ws, lambda m: m.get("type") == "state" and m.get("state") == "interrupted")
    for _ in range(26):
        ws.send_bytes(QUIET)                          # ...and the recogniser hears nothing
    seen = collect(ws, lambda m: m.get("type") == "state" and m.get("state") == "listening")
    assert seen[-1]["state"] == "listening"


def test_client_barge_in_after_the_server_thinks_it_is_done_still_keeps_generations_in_step():
    """The browser raises its audio gate to gen+1 the moment it hears you. If the server had already finished (its estimate of playback
    ran out a little early) it must still move to gen+1, or every later reply would be dropped by the browser as stale."""
    _, c = make(["mera leave balance kitna hai"])
    ws = open_ws(c)
    ws.send_text(json.dumps({"type": "barge_in", "played_ms": 100, "gen": 0}))      # nothing is playing server-side
    seen = collect(ws, lambda m: m.get("type") == "clear_audio")
    assert seen[-1]["gen"] == 1
    utter(ws)
    seen = collect(ws, lambda m: m.get("type") == "audio", tools={"get_leave_balance": {"casual_left": 4, "sick_left": 2}})
    assert seen[-1]["gen"] >= 1


def test_she_speaks_first_with_a_short_hello_that_says_she_is_an_ai_and_uses_the_name():
    eng, c = make([], open_hello=True)
    with c.websocket_connect("/realtime") as ws:
        ws.send_text(json.dumps({"type": "hello", "ticket": ticket()}))
        msgs = collect(ws, lambda m: m.get("type") == "assistant_text")
    said = next(m["text"] for m in msgs if m.get("type") == "assistant_text")
    assert "Asha" in said or "आशा" in said or "Asha" in said.title()
    assert re.search(r"\bAI\b", said) and re.search(r"Naina|नैना", said)
    assert said.count("?") <= 1 and len(said) < 140


def test_no_hello_when_switched_off():
    eng, c = make([], open_hello=False)
    with c.websocket_connect("/realtime") as ws:
        ws.send_text(json.dumps({"type": "hello", "ticket": ticket()}))
        first = [ws.receive_json() for _ in range(2)]
    assert [m["type"] for m in first] == ["ready", "state"]


def test_a_feeling_is_understood_as_a_feeling_and_a_real_request_is_not():
    for text, kind in [("bahut stress ho raha hai", "stress"), ("mann udaas hai aaj", "sad"), ("main bahut thak gaya hoon", "tired"), ("mujhe bahut gussa aa raha hai", "angry"), ("main aaj bahut khush hoon", "happy"), ("मैं बहुत परेशान हूँ", "stress")]:
        u = _nlu.parse(text)
        assert (u.act, u.intent) == ("feeling", f"feeling_{kind}"), text
    for text in ("mera leave balance batao", "kal ki attendance kya thi", "thank you", "hello"):
        assert _nlu.parse(text).act != "feeling", text


def test_a_feeling_gets_a_warm_reply_and_never_an_hr_data_answer():
    import random
    from app.realtime import phrases
    rng = random.Random(5)
    for kind in ("stress", "sad", "tired", "angry", "happy"):
        for profile in ("hinglish", "hindi", "english", "roman_hindi"):
            seen = {phrases.say(f"feeling_{kind}", profile, rng) for _ in range(40)}
            assert len(seen) >= 4, (kind, profile)                       # four different replies per feeling
            for line in seen:
                assert "{{" not in line and "<" not in line and line.count("?") <= 1


def _hello_text(profile):
    eng, c = make([], open_hello=True, load_profile=True)
    with c.websocket_connect("/realtime") as ws:
        ws.send_text(json.dumps({"type": "hello", "ticket": ticket()}))
        msgs = collect(ws, lambda m: m.get("type") == "assistant_text", tools={"get_my_profile": profile} if profile is not None else {})
    return next(m["text"] for m in msgs if m.get("type") == "assistant_text"), msgs


def test_she_wishes_a_happy_birthday_and_a_work_anniversary_when_it_is_that_day():
    text, msgs = _hello_text({"designation": "Sales Executive", "department": "Sales", "manager_first_name": "Rahul", "years_with_company": 2, "shift_start": "10:00", "shift_end": "19:00", "today_status": "checked_in", "special_day": "birthday", "anniversary_years": 0})
    assert any(m.get("type") == "tool_request" and m["name"] == "get_my_profile" for m in msgs)
    assert re.search(r"birthday|जन्मदिन|janmadin", text, re.I) and re.search(r"\bAI\b", text)
    text2, _ = _hello_text({"designation": "", "department": "", "manager_first_name": "", "years_with_company": 3, "shift_start": "", "shift_end": "", "today_status": "no_shift", "special_day": "work_anniversary", "anniversary_years": 3})
    assert re.search(r"3|तीन|three", text2) and re.search(r"anniversary|एनिवर्सरी|saal|साल|years", text2, re.I) and "<" not in text2 and "{" not in text2


def test_an_ordinary_day_gets_the_ordinary_hello_and_a_failed_lookup_never_blocks_it():
    text, _ = _hello_text({"special_day": "", "years_with_company": 1})
    assert not re.search(r"birthday|anniversary|जन्मदिन|janmadin", text, re.I)
    text2, _ = _hello_text(None)                 # the browser cannot answer the lookup: she still says hello (after a short wait)
    assert re.search(r"Naina|नैना", text2) and re.search(r"\bAI\b", text2)


def test_what_she_knows_about_the_caller_goes_to_the_model_as_work_basics_only():
    from app.realtime.memory import Memory
    m = Memory(8, "Asha")
    assert "caller:" not in m.prompt_context()                       # nothing known yet beyond the first name
    m.facts["get_my_profile"] = {"designation": "Sales Executive", "department": "Sales", "manager_first_name": "Rahul", "years_with_company": 2, "shift_start": "10:00", "shift_end": "19:00", "today_status": "checked_in", "special_day": "", "anniversary_years": 0, "salary": 99999}
    ctx = m.prompt_context()
    assert "role=Sales Executive" in ctx and "manager=Rahul" in ctx and "today=checked_in" in ctx and "shift_today=10:00-19:00" in ctx
    assert "99999" not in ctx and "salary" not in ctx


def test_the_profile_tool_is_in_the_schema_takes_no_arguments_and_refuses_identity_arguments():
    from app.realtime.tools import TOOLS, ToolError, validate_call
    assert "get_my_profile" in TOOLS and TOOLS["get_my_profile"]["params"] == {} and not TOOLS["get_my_profile"]["consequential"]
    assert validate_call("get_my_profile", {}) == {}
    with pytest.raises(ToolError):
        validate_call("get_my_profile", {"employee_id": "x"})
    assert not {"salary", "bank", "aadhaar", "pan", "medical"} & set(TOOLS["get_my_profile"]["result"])
