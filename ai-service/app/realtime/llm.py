"""Optional local-LLM path for utterances the rules cannot place ("thoda samjhao", chit-chat, how-to questions).

Off unless RT_BRAIN=ollama. The model (Qwen2.5-1.5B-Instruct Q4_K_M or the LoRA-adapted build, served by Ollama on this
machine) streams text; the code around it enforces what the model may not do, whatever it says:

  * only READ-ONLY tools, validated against the schema, at most 2 per turn; a write is never run from here (writes go
    through the rule policy's confirmation flow)
  * the reply may mention data only as {{field}} of a tool result obtained in this turn; any digit the model invents,
    any URL/e-mail, and any unfilled placeholder make the whole reply unusable -> the caller falls back to the rule reply
  * replies are cut into sentences and spoken as they arrive; a barge-in cancels the stream (httpx request is cancelled)
"""
from __future__ import annotations

import json
import pathlib
import re
from typing import AsyncIterator, Awaitable, Callable

from . import phrases
from .render import FIELD, MissingField, fill_fields
from .tools import TOOLS, ToolError, is_consequential, validate_call
from .tts_stream import split_sentences

SYSTEM = (pathlib.Path(__file__).parent / "data" / "system_prompt.txt").read_text("utf-8")
TOOL_CALL = re.compile(r"<tool_call>\s*(\{.*?\})\s*</tool_call>", re.S)
BAD_TEXT = re.compile(r"https?://|www\.|[\w.+-]+@[\w-]+\.\w+")
_SENT = re.compile(r"(?<=[.!?।])\s+")
Stream = Callable[[list[dict]], AsyncIterator[str]]


async def ollama_stream(url: str, model: str, messages: list[dict]) -> AsyncIterator[str]:
    import httpx  # noqa: PLC0415

    async with httpx.AsyncClient(timeout=httpx.Timeout(30, connect=3)) as c:
        async with c.stream("POST", f"{url}/api/chat", json={"model": model, "messages": messages, "stream": True, "keep_alive": "10m",
                                                             "options": {"temperature": 0.3, "top_p": 0.9, "num_predict": 160, "num_ctx": 2048}}) as r:
            r.raise_for_status()
            async for line in r.aiter_lines():
                if line:
                    d = json.loads(line)
                    if d.get("message", {}).get("content"):
                        yield d["message"]["content"]
                    if d.get("done"):
                        return


class LocalLLM:
    def __init__(self, stream: Stream):
        self.stream = stream

    def _messages(self, u, m, extra: list[dict]) -> list[dict]:
        hist = [{"role": "user" if who == "employee" else "assistant", "content": t} for who, t in list(m.turns)[-6:]]
        sysmsg = SYSTEM + f"\nContext: {m.prompt_context()}. Reply in {m.lang.replace('_', ' ')}."
        return [{"role": "system", "content": sysmsg}, *hist, *extra]

    async def respond(self, u, m, io) -> bool:
        """True if it answered (even partly). False means nothing was spoken and the caller should use the rule reply.

        Text is spoken as it streams, one validated sentence at a time, so the first words play while the model is still
        writing. A sentence is held back until the next one starts (or the stream ends) so that "Dekhti hoon. <tool_call>"
        is recognised as a tool round, not spoken as an answer. Every guard of the old whole-reply check now runs per
        sentence; if a later sentence fails, speaking stops there (what was already said was itself validated).
        """
        extra: list[dict] = []
        data: dict = {}
        spoken = False
        try:
            for _round in range(3):
                text, spoken_now, ok = await self._stream_round(self._messages(u, m, extra), data, io)
                spoken = spoken or spoken_now
                if not ok:
                    return spoken
                calls = TOOL_CALL.findall(text)
                if not calls:
                    return spoken
                if spoken_now:
                    return True                        # never run a tool after text was already spoken this round
                if _round == 2 or len(calls) > 1:
                    return False
                try:
                    c = json.loads(calls[0])
                    name, args = c["name"], validate_call(c["name"], c.get("arguments", {}))
                except (ValueError, KeyError, ToolError):
                    return False
                if name not in TOOLS or is_consequential(name):
                    return False                       # writes only via the confirmation flow
                res = await io.tool(name, args)
                data.update(res)
                extra += [{"role": "assistant", "content": text}, {"role": "tool", "content": json.dumps(res, ensure_ascii=False)}]
        except Exception as e:  # noqa: BLE001 - Ollama down/slow/garbled: fall back to the rules (unless words were already spoken)
            if type(e).__name__ in ("CancelledError", "ToolFailed"):
                raise
            return spoken
        return spoken

    async def _stream_round(self, messages: list[dict], data: dict, io) -> tuple[str, bool, bool]:
        """One model call. Returns (full text, whether any sentence was spoken, whether the text passed every guard)."""
        buf, done, spoken = "", 0, False          # `done`: characters of buf already spoken or dropped
        stream = self.stream(messages)
        try:
            async for chunk in stream:
                buf += chunk
                if "<tool_call>" in buf:
                    continue                       # a tool call: read it to the end, speak nothing from this round
                # complete sentences of the unspoken tail, all but the last one (the last may continue)
                tail = buf[done:]
                parts = _SENT.split(tail)
                if len(parts) < 2:
                    continue
                ready, rest = parts[:-1], parts[-1]
                if rest.lstrip().startswith("<"):
                    continue                       # maybe the start of <tool_call>
                for sent in split_sentences(" ".join(ready), min_chars=1):
                    if not await self._say(sent, data, io):
                        return buf, spoken, False
                    spoken = True
                done = len(buf) - len(rest)
        finally:
            aclose = getattr(stream, "aclose", None)
            if aclose:
                await aclose()                      # cancel the HTTP stream at once (barge-in)
        if "<tool_call>" in buf:
            return buf, spoken, True
        tail = TOOL_CALL.sub("", buf[done:]).strip()
        if tail:
            for sent in split_sentences(tail, min_chars=1):
                if not await self._say(sent, data, io):
                    return buf, spoken, False
                spoken = True
        return buf, spoken, True

    async def _say(self, sent: str, data: dict, io) -> bool:
        sent = sent.strip()
        if not sent or BAD_TEXT.search(sent):
            return False
        if re.search(r"\d", FIELD.sub("", sent)):
            return False                                # the model invented a number
        try:
            sent = fill_fields(sent, data)
        except MissingField:
            return False
        await io.say_text(sent)
        return True
