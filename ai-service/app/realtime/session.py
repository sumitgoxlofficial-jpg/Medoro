"""One live conversation.

Concurrency model: audio frames arrive on the receive loop and are handled inline (VAD/endpointing is microseconds);
slow things (ASR partials/finals, the reply) run as tasks. Every reply carries a *generation id*. Barge-in does
exactly this, in order:

  1. detect speech while the assistant is speaking (server VAD, or the client's own `barge_in` hint)
  2. gen += 1                       -> everything produced for the old generation is now stale
  3. cancel the reply task          -> generation, tool waits and speech synthesis stop at their next await
  4. send clear_audio(gen)          -> the browser drops queued/playing audio of older generations at once
  5. record what was actually heard -> memory keeps the spoken part (marked cut off), not the unspoken rest
  6. capture the new utterance, interpret it with the preserved topic, answer it

A stale audio frame can never be played: the browser ignores frames whose generation is below the one in the last
clear_audio, and the server never sends frames for a cancelled generation.
"""
from __future__ import annotations

import asyncio
import json
import logging
import random
import struct
import time
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from typing import Any, Awaitable, Callable

from . import lang as langmod
from . import nlu as nlumod
from . import phrases, render
from .asr import ASR
from .config import Settings
from .memory import Memory
from .policy import Policy, ToolFailed
from .tools import ToolError, is_consequential, validate_call
from .tts_stream import RATE, TTS, split_sentences

log = logging.getLogger("medoro.realtime")
IST = timezone(timedelta(hours=5, minutes=30))   # the greeting follows India time
from .vad import FRAME, Endpointer

HEADER = struct.Struct("<4sIHH")      # b"MAUD", generation, sequence, flags (bit0: first chunk of a sentence)
CHUNK = RATE // 5 * 2                 # 200 ms of PCM16 per websocket frame


@dataclass
class TurnMetrics:
    t_speech_end: float = 0.0
    t_final: float = 0.0
    t_first_text: float = 0.0
    t_first_audio: float = 0.0

    def as_dict(self) -> dict:
        d = {}
        if self.t_final and self.t_speech_end:
            d["asr_final_ms"] = int((self.t_final - self.t_speech_end) * 1000)
        if self.t_first_text and self.t_final:
            d["first_text_ms"] = int((self.t_first_text - self.t_final) * 1000)
        if self.t_first_audio and self.t_speech_end:
            d["speech_end_to_first_audio_ms"] = int((self.t_first_audio - self.t_speech_end) * 1000)
        return d


class Session:
    def __init__(self, *, settings: Settings, send_json: Callable[[dict], Awaitable[None]], send_bytes: Callable[[bytes], Awaitable[None]],
                 asr: ASR, vad, tts: TTS, policy: Policy, name: str = "", lang: str = "hinglish", seed: int | None = None):
        self.s = settings
        self._send_json, self._send_bytes = send_json, send_bytes
        self.asr, self.tts, self.policy = asr, tts, policy
        self.ep = Endpointer(vad, settings.vad_threshold, settings.speech_start_ms, settings.end_silence_ms, settings.min_speech_ms, settings.preroll_ms, int(settings.max_utterance_s * 1000))
        self.mem = Memory(settings.memory_turns, name)
        if lang in phrases.PROFILES:
            self.mem.lang = lang
        self.rng = random.Random(seed)
        self.id = uuid.uuid4().hex[:12]
        self.gen = 0
        self.state = "listening"
        self.inbuf = bytearray()
        self.gen_task: asyncio.Task | None = None
        self.final_tasks: set[asyncio.Task] = set()
        self.partial_task: asyncio.Task | None = None
        self.q: asyncio.Queue | None = None
        self.speaker_task: asyncio.Task | None = None
        self.sent: list[tuple[str, int]] = []      # (sentence, cumulative ms) for the current generation
        self.speak_t0 = 0.0
        self.speaking_until = 0.0
        self.pending_tools: dict[str, asyncio.Future] = {}
        self.metrics = TurnMetrics()
        self.last_activity = time.monotonic()
        self.checked_in = False
        self.closed = False
        self.t_started = time.monotonic()
        self.stats = {"turns": 0, "interruptions": 0, "interrupt_ms": []}
        self._barge_seen = 0.0
        self.log: list[tuple[str, str]] = []

    # ────────────────────────────────────────────────── plumbing
    async def send(self, **msg: Any) -> None:
        if not self.closed:
            await self._send_json(msg)

    async def set_state(self, state: str) -> None:
        if state != self.state:
            self.state = state
            await self.send(type="state", state=state, gen=self.gen)

    @property
    def assistant_speaking(self) -> bool:
        return self.state == "speaking" or time.monotonic() < self.speaking_until

    async def start(self) -> None:
        await self.send(type="ready", session=self.id, sample_rate_in=self.s.sample_rate_in, sample_rate_out=RATE, gen=self.gen, vad=getattr(self.ep.vad, "name", "?"))
        await self.send(type="state", state="listening", gen=self.gen)
        if self.s.open_hello:
            # In the background: the profile lookup needs the browser's answer, which this connection's receive loop (started after start() returns) delivers.
            self.hello_task = asyncio.get_running_loop().create_task(self._hello())
        self.idle_task = asyncio.get_running_loop().create_task(self._idle_loop())

    async def _load_profile(self) -> dict:
        """Her knowing who is calling: the caller's work basics, fetched once through their own session. Short timeout: a slow lookup never delays the hello for long."""
        try:
            data = await asyncio.wait_for(_IO(self, self.gen).tool("get_my_profile", {}), 2.5)
        except Exception:  # noqa: BLE001 - she simply does not know more than the first name
            return {}
        self.mem.facts["get_my_profile"] = data
        return data

    async def _hello(self) -> None:
        """She speaks first, like a person picking up: a hello for the hour (a birthday or work-anniversary wish when it is that day), who she is (an AI assistant, said plainly) and 'go ahead'."""
        profile = await self._load_profile() if self.s.load_profile else {}
        hour = datetime.now(IST).hour
        act = "open_call_morning" if hour < 12 else "open_call_day" if hour < 17 else "open_call_evening"
        special = str(profile.get("special_day") or "")
        if special == "birthday":
            act = "open_call_birthday"
        elif special == "work_anniversary":
            act = "open_call_anniversary"
        name = (self.mem.name or "").strip()
        text = phrases.say(act, self.mem.lang, self.rng, name_ji=f"{name} ji" if name else "", years=str(profile.get("anniversary_years") or ""))
        self.gen += 1
        self.q = asyncio.Queue()
        self.sent, self.speak_t0 = [], 0.0
        gen = self.gen
        self.speaker_task = asyncio.get_running_loop().create_task(self._speaker(gen, self.q))
        self.log.append(("assistant", text))
        self.mem.add("assistant", text)
        await self.q.put((text, self.mem.lang))
        await self.q.put(None)

    async def close(self, reason: str = "ended") -> None:
        if self.closed:
            return
        for t in [self.gen_task, self.partial_task, self.speaker_task, getattr(self, "idle_task", None), getattr(self, "hello_task", None), *self.final_tasks]:
            if t and not t.done():
                t.cancel()
        for f in self.pending_tools.values():
            if not f.done():
                f.cancel()
        await self.send(type="end", reason=reason)
        self.closed = True

    # ────────────────────────────────────────────────── audio in
    async def on_audio(self, data: bytes) -> None:
        if self.closed:
            return
        self.inbuf += data
        fb = FRAME * 2
        while len(self.inbuf) >= fb:
            frame = bytes(self.inbuf[:fb])
            del self.inbuf[:fb]
            ev = self.ep.feed(frame)
            if ev is None:
                continue
            self.last_activity = time.monotonic()
            if ev.kind == "speech_start":
                self._barge_seen = time.monotonic()
                await self.send(type="vad", speaking=True)
                if self.state == "listening":
                    await self.set_state("hearing")
                if self.s.partial_every_ms > 0:   # 0 = no live partials (a CPU-only PC needs all its cores for the final transcript)
                    self.partial_task = asyncio.get_running_loop().create_task(self._partials())
            elif ev.kind == "speech_continue":
                # real barge-in: sustained speech while the assistant is talking (or about to)
                if (self.assistant_speaking or self.state in ("thinking", "speaking")) and self.ep.speech_ms >= self.s.barge_in_ms:
                    await self.interrupt(source="server_vad")
            elif ev.kind == "speech_end":
                await self.send(type="vad", speaking=False)
                if self.partial_task:
                    self.partial_task.cancel()
                if not ev.audio:
                    await self._back_to_listening()       # a click or cough: never leave the call stuck in hearing/interrupted
                    continue
                self.metrics = TurnMetrics(t_speech_end=time.monotonic())
                t = asyncio.get_running_loop().create_task(self._final(ev.audio))
                self.final_tasks.add(t)
                t.add_done_callback(self.final_tasks.discard)

    async def _partials(self) -> None:
        try:
            while self.ep.active:
                await asyncio.sleep(self.s.partial_every_ms / 1000)
                if not self.ep.active:
                    break
                text = await self.asr.partial(self.ep.snapshot())
                if text:
                    await self.send(type="transcript", partial=True, text=text)
        except asyncio.CancelledError:
            pass

    async def _final(self, audio: bytes) -> None:
        t0 = time.monotonic()
        try:
            text, _lang = await self.asr.final(audio)
        except Exception:  # noqa: BLE001 - say why the call went silent instead of failing quietly
            log.exception("asr failed on %.1fs of audio", len(audio) / 32000)
            await self.send(type="error", code="asr_failed", message="speech recognition failed")
            await self.set_state("listening")
            return
        self.metrics.t_final = time.monotonic()
        text = text.strip()
        log.info("heard %.1fs of audio in %.1fs: %r (lang=%s)", len(audio) / 32000, time.monotonic() - t0, text[:80], _lang)
        if not text:
            await self._back_to_listening()
            return
        await self.handle_text(text, source="voice")

    async def _back_to_listening(self) -> None:
        """Noise that opened (or barged into) a turn but produced no words: go back to listening unless a reply is under way."""
        busy = (self.gen_task is not None and not self.gen_task.done()) or self.assistant_speaking
        if self.state in ("hearing", "interrupted") and not busy:
            await self.set_state("listening")

    # ────────────────────────────────────────────────── control messages
    async def on_message(self, msg: dict) -> None:
        t = msg.get("type")
        self.last_activity = time.monotonic()
        if t == "text" and isinstance(msg.get("text"), str) and msg["text"].strip():
            self.metrics = TurnMetrics(t_speech_end=time.monotonic(), t_final=time.monotonic())
            await self.handle_text(msg["text"].strip()[:500], source="typed")
        elif t == "barge_in":
            await self.interrupt(source="client_vad", played_ms=msg.get("played_ms"))
        elif t == "playback" and msg.get("state") == "ended" and msg.get("gen") == self.gen:
            self.speaking_until = 0.0
            if self.state == "speaking" and (self.gen_task is None or self.gen_task.done()):
                await self.set_state("listening")
        elif t == "tool_result":
            f = self.pending_tools.pop(str(msg.get("id")), None)
            if f and not f.done():
                f.set_result(msg)
        elif t == "end":
            await self.close("client_end")
        elif t == "ping":
            await self.send(type="pong")

    # ────────────────────────────────────────────────── barge-in
    async def interrupt(self, source: str = "", played_ms: float | None = None) -> None:
        busy = (self.gen_task is not None and not self.gen_task.done()) or self.assistant_speaking
        if not busy:
            if source == "client_vad":
                # The browser already raised its audio gate to gen+1 when it heard the employee. Even if our own estimate says
                # playback is over, move to the same generation, or every later reply would be dropped by the browser as stale.
                self.gen += 1
                await self.send(type="clear_audio", gen=self.gen, source=source)
            return
        t0 = time.monotonic()
        old = self.gen
        self.gen += 1                                   # 2. everything of the old generation is stale
        heard = self._heard_text(played_ms)
        if self.gen_task and not self.gen_task.done():
            self.gen_task.cancel()                      # 3.
        if self.speaker_task and not self.speaker_task.done():
            self.speaker_task.cancel()
        self.q = None
        self.sent = []
        self.speaking_until = 0.0
        await self.send(type="clear_audio", gen=self.gen, source=source)     # 4.
        if heard:
            self.mem.add("assistant", heard + " —")     # 5. what the employee actually heard, marked as cut off
        self.stats["interruptions"] += 1
        self.stats["interrupt_ms"].append(int((time.monotonic() - t0) * 1000))
        self.metrics = TurnMetrics()
        await self.set_state("interrupted")
        self.log.append(("interrupt", f"gen {old}->{self.gen} via {source}"))

    def _heard_text(self, played_ms: float | None) -> str:
        if not self.sent:
            return ""
        played = played_ms if played_ms is not None else max(0.0, (time.monotonic() - self.speak_t0) * 1000 - 250)
        return " ".join(txt for txt, end in self.sent if end <= played + 150)

    # ────────────────────────────────────────────────── one employee turn
    async def handle_text(self, text: str, source: str = "voice") -> None:
        if self.assistant_speaking or (self.gen_task and not self.gen_task.done()):
            await self.interrupt(source="new_utterance")   # a new utterance always supersedes an unfinished reply
        self.stats["turns"] += 1
        if not self.mem.lang_pinned:
            self.mem.lang = langmod.detect(text, self.mem.lang)
        u = nlumod.parse(text, self.mem.ctx(speaking=self.state in ("interrupted",)))
        u.interrupted = self.state == "interrupted"
        await self.send(type="transcript", partial=False, text=text, intent=u.intent, act=u.act, gen=self.gen)
        self.log.append(("employee", text))
        await self.set_state("thinking")
        self.checked_in = False
        gen = self.gen
        self.q = asyncio.Queue()
        self.sent, self.speak_t0 = [], 0.0
        self.speaker_task = asyncio.get_running_loop().create_task(self._speaker(gen, self.q))
        self.gen_task = asyncio.get_running_loop().create_task(self._reply(u, gen))

    async def _reply(self, u, gen: int) -> None:
        io = _IO(self, gen)
        try:
            await self.policy.respond(u, self.mem, io)
            if gen == self.gen and self.q:
                await self.q.put(None)                  # end of reply
                if self.speaker_task:
                    await self.speaker_task
            if gen == self.gen:
                await self.send(type="metrics", **self.metrics.as_dict())
                if self.state in ("thinking",):
                    await self.set_state("listening")
        except asyncio.CancelledError:
            pass
        except Exception as e:  # noqa: BLE001 - one bad turn must not kill the call
            log.exception("reply failed")
            if gen == self.gen:
                await self.send(type="error", code="reply_failed", message=type(e).__name__)
                await self.set_state("listening")

    async def _speaker(self, gen: int, q: asyncio.Queue) -> None:
        """Sentence by sentence: synthesise, then send in 200 ms frames. The next sentence is made while the previous plays."""
        seq, cum_ms = 0, 0
        try:
            while True:
                item = await q.get()
                if item is None or gen != self.gen:
                    break
                text, lang = item
                pcm = await self.tts.synth(text, lang)
                if gen != self.gen:                      # barge-in happened while synthesising: drop it
                    break
                if not self.speak_t0:
                    self.speak_t0 = time.monotonic()
                    self.metrics.t_first_audio = self.speak_t0
                    await self.set_state("speaking")
                await self.send(type="assistant_text", gen=gen, text=text)
                for i in range(0, len(pcm), CHUNK):
                    if gen != self.gen:
                        return
                    await self._send_bytes(HEADER.pack(b"MAUD", gen, seq & 0xFFFF, 1 if i == 0 else 0) + pcm[i:i + CHUNK])
                    seq += 1
                cum_ms += int(len(pcm) / 2 / RATE * 1000)
                self.sent.append((text, cum_ms))
                self.speaking_until = self.speak_t0 + cum_ms / 1000 + 0.3
        except asyncio.CancelledError:
            pass

    # ────────────────────────────────────────────────── silence and limits
    async def _idle_loop(self) -> None:
        try:
            while not self.closed:
                await asyncio.sleep(1.0)
                now = time.monotonic()
                if now - self.t_started > self.s.max_session_s:
                    await self.send(type="notice", code="max_duration")
                    return await self.close("max_duration")
                quiet = now - self.last_activity
                busy = self.ep.active or self.assistant_speaking or (self.gen_task is not None and not self.gen_task.done())
                if busy:
                    continue
                if quiet > self.s.idle_close_s:
                    return await self.close("idle")
                if quiet > self.s.silence_checkin_s and not self.checked_in:
                    self.checked_in = True       # one gentle check-in, never a hang-up
                    self.gen += 1
                    self.q = asyncio.Queue()
                    self.sent, self.speak_t0 = [], 0.0
                    gen = self.gen
                    self.speaker_task = asyncio.get_running_loop().create_task(self._speaker(gen, self.q))
                    await self.q.put((phrases.say("silence_checkin", self.mem.lang, self.rng), self.mem.lang))
                    await self.q.put(None)
        except asyncio.CancelledError:
            pass


class _IO:
    """What the dialogue policy talks to: speak, and call HRMS tools (via the browser)."""

    def __init__(self, s: Session, gen: int):
        self.s, self.gen, self.rng = s, gen, s.rng
        self._wrote = False        # first sentence of this reply is already in memory

    def _live(self) -> None:
        if self.gen != self.s.gen:
            raise asyncio.CancelledError()

    async def say_text(self, text: str) -> str:
        self._live()
        if not self.s.metrics.t_first_text:
            self.s.metrics.t_first_text = time.monotonic()
        self.s.log.append(("assistant", text))
        turns = self.s.mem.turns
        if self._wrote and turns and turns[-1][0] == "assistant":
            turns[-1] = ("assistant", turns[-1][1] + " " + text)     # streamed sentences of one reply = one turn
        else:
            self.s.mem.add("assistant", text)
            self._wrote = True
        for sent in split_sentences(text):
            if self.s.q is not None:
                await self.s.q.put((sent, self.s.mem.lang))
        return text

    async def say(self, act: str, result: dict | None = None, **slots: str) -> str:
        self._live()
        try:
            text = render.fill_fields(phrases.say(act, self.s.mem.lang, self.rng, **slots), result)
        except render.MissingField:
            text = phrases.say("not_available", self.s.mem.lang, self.rng)
        return await self.say_text(text)

    async def tool(self, name: str, args: dict, confirmed: bool = False) -> dict:
        self._live()
        try:
            args = validate_call(name, args)
        except ToolError as e:
            raise ToolFailed(str(e)) from e
        if is_consequential(name) and not confirmed:
            raise ToolFailed("consequential tool without confirmation")   # belt and braces: the policy confirms first
        cid = uuid.uuid4().hex[:10]
        fut: asyncio.Future = asyncio.get_running_loop().create_future()
        self.s.pending_tools[cid] = fut
        await self.s.send(type="tool_request", id=cid, name=name, args=args, gen=self.gen)
        try:
            msg = await asyncio.wait_for(fut, self.s.s.tool_timeout_s)
        except asyncio.TimeoutError as e:
            self.s.pending_tools.pop(cid, None)
            raise ToolFailed("timeout") from e
        self._live()
        if not msg.get("ok") or not isinstance(msg.get("data"), dict):
            raise ToolFailed(str(msg.get("error", "failed"))[:80])
        return msg["data"]
