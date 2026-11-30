"""WebSocket endpoint /realtime (mounted by app.main).

First message must be {"type":"hello","ticket":"..."}; the ticket is minted by the HRMS for the signed-in employee, is
single use and expires in ~90 s. Binary frames in = PCM16 mono 16 kHz. Binary frames out = 8-byte header + PCM16 mono 24 kHz
(see session.HEADER). JSON messages are documented in voice-engine/docs/REALTIME.md.
"""
from __future__ import annotations

import asyncio
import json
import logging
import os

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from .asr import ASR
from .config import Settings
from .policy import Policy
from .session import Session
from .ticket import TicketError, Verifier
from .tts_stream import TTS
from .vad import make_vad

log = logging.getLogger("medoro.realtime")


class Engine:
    """Shared, process-wide parts: models, the ticket verifier and the session limit."""

    def __init__(self, asr: ASR, tts: TTS, token: str, settings: Settings | None = None, vad_factory=make_vad, policy: Policy | None = None):
        self.s = settings or Settings()
        self.asr, self.tts, self.vad_factory = asr, tts, vad_factory
        if policy is None and self.s.brain == "ollama":
            from .llm import LocalLLM, ollama_stream  # noqa: PLC0415

            policy = Policy(LocalLLM(lambda msgs: ollama_stream(self.s.ollama_url, self.s.llm_model, msgs)))
        self.cf = None
        if policy is None and self.s.brain == "cloudflare":
            from .cloudflare_ai import CloudflareAI  # noqa: PLC0415
            from .llm import LocalLLM, ollama_stream  # noqa: PLC0415

            self.cf = CloudflareAI()
            if not self.cf.cfg.configured:
                log.error("RT_BRAIN=cloudflare but CLOUDFLARE_ACCOUNT_ID / CLOUDFLARE_API_TOKEN are not set: rule replies only")
            elif os.environ.get("CF_AI_OLLAMA_FALLBACK", "").lower() in ("1", "true", "yes"):
                async def stream(msgs):                   # Cloudflare first; the local model only if Cloudflare produced nothing
                    try:
                        async for t in self.cf.stream(msgs):
                            yield t
                        return
                    except Exception as e:  # noqa: BLE001
                        if type(e).__name__ == "CancelledError":
                            raise
                    async for t in ollama_stream(self.s.ollama_url, self.s.llm_model, msgs):
                        yield t
                policy = Policy(LocalLLM(stream))
            else:
                policy = Policy(LocalLLM(self.cf.stream))
        self.policy = policy or Policy()
        self.verifier = Verifier(token, self.s.ticket_ttl_s) if len(token) >= 24 else None
        self.active: set[Session] = set()

    def status(self) -> dict:
        import importlib.util  # noqa: PLC0415

        return {"enabled": self.verifier is not None, "asr_installed": importlib.util.find_spec("faster_whisper") is not None, "sessions": len(self.active), "max_sessions": self.s.max_sessions, "brain": self.s.brain, **({"cloudflare": self.cf.stats()} if self.cf else {}),
                **({"speech": {k: v.stats() for k, v in (("asr", self.asr), ("tts", self.tts)) if hasattr(v, "stats")}} if any(hasattr(v, "stats") for v in (self.asr, self.tts)) else {})}


def build_router(engine: Engine) -> APIRouter:
    r = APIRouter()

    @r.websocket("/realtime")
    async def realtime(ws: WebSocket) -> None:
        await ws.accept()
        sess: Session | None = None
        try:
            if engine.verifier is None:
                await ws.send_json({"type": "error", "code": "unavailable"}); return await ws.close(1011)
            try:
                hello = json.loads(await asyncio.wait_for(ws.receive_text(), 10))
                if hello.get("type") != "hello":
                    raise TicketError("no hello")
                claims = engine.verifier.verify(str(hello.get("ticket", "")))
            except (TicketError, ValueError, asyncio.TimeoutError, KeyError):
                await ws.send_json({"type": "error", "code": "unauthorised"}); return await ws.close(4401)
            if len(engine.active) >= engine.s.max_sessions:
                await ws.send_json({"type": "error", "code": "busy", "message": "Voice is busy, try again in a moment."}); return await ws.close(4429)
            lock = asyncio.Lock()

            async def send_json(m: dict) -> None:
                async with lock:
                    await ws.send_text(json.dumps(m, ensure_ascii=False))

            async def send_bytes(b: bytes) -> None:
                async with lock:
                    await ws.send_bytes(b)

            lang = claims.get("lang") if claims.get("lang") in ("hinglish", "hindi", "english", "roman_hindi") else "hinglish"
            sess = Session(settings=engine.s, send_json=send_json, send_bytes=send_bytes, asr=engine.asr, vad=engine.vad_factory(), tts=engine.tts,
                           policy=engine.policy, name=str(claims.get("name", ""))[:40], lang=lang)
            engine.active.add(sess)
            await sess.start()
            while not sess.closed:
                m = await ws.receive()
                if m["type"] == "websocket.disconnect":
                    break
                if m.get("bytes") is not None:
                    await sess.on_audio(m["bytes"])
                elif m.get("text") is not None:
                    try:
                        msg = json.loads(m["text"])
                    except ValueError:
                        continue
                    if isinstance(msg, dict):
                        await sess.on_message(msg)
        except WebSocketDisconnect:
            pass
        except Exception as e:  # noqa: BLE001
            log.warning("realtime session failed: %s", type(e).__name__)
        finally:
            if sess:
                engine.active.discard(sess)
                await sess.close("disconnected")
            try:
                await ws.close()
            except Exception:  # noqa: BLE001
                pass

    return r
