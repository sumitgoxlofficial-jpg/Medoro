"""Cloud speech for live calls: Cloudflare Workers AI recognition (ASR) and Azure Speech voice (TTS).

  RT_ASR=cloudflare   utterance -> Deepgram Nova-3 (Hindi / Hinglish / English), Whisper large-v3-turbo as fallback
  RT_TTS=azure        sentence  -> Azure neural voice (hi-IN for Hindi/Hinglish, en-IN for English), 24 kHz PCM

Credentials come from this process's environment only (CLOUDFLARE_ACCOUNT_ID / CLOUDFLARE_API_TOKEN, AZURE_SPEECH_KEY /
AZURE_SPEECH_REGION); they are never logged, never in errors or stats, never sent to the browser. A failed turn never leaves a
call silent for ever: ASR errors are reported by the session, and a failed voice falls back to `fallback` (the local voice) or,
with none, to a short silence plus an error log.

Azure Speech free tier (F0): 0.5 M neural characters per month. The voice counts characters per UTC month and warns at 80%.
"""
from __future__ import annotations

import asyncio
import base64
import io
import logging
import os
import re
import time
import wave
from collections import OrderedDict, deque
from datetime import datetime, timezone
from xml.sax.saxutils import escape

import httpx

from .tts_stream import RATE, TTS

log = logging.getLogger("medoro.cloud_speech")
CF_API = "https://api.cloudflare.com/client/v4"


class SpeechError(Exception):
    """Never carries a key, a token or the audio."""


def _pct(xs, p):
    s = sorted(xs)
    return round(s[min(len(s) - 1, int(len(s) * p))]) if s else None


def _wav(pcm: bytes, rate: int = 16_000) -> bytes:
    b = io.BytesIO()
    with wave.open(b, "wb") as w:
        w.setnchannels(1), w.setsampwidth(2), w.setframerate(rate), w.writeframes(pcm)
    return b.getvalue()


class CloudflareASR:
    """ASR protocol (app/realtime/asr.py). Whole-utterance recognition; no partials (they cost a request each and the cloud adds delay)."""

    def __init__(self, account_id: str | None = None, token: str | None = None, transport: httpx.AsyncBaseTransport | None = None):
        self.account = (account_id if account_id is not None else os.environ.get("CLOUDFLARE_ACCOUNT_ID", "")).strip()
        self._token = (token if token is not None else os.environ.get("CLOUDFLARE_API_TOKEN", "")).strip()
        self.model = os.environ.get("CF_ASR_MODEL", "@cf/deepgram/nova-3")
        self.fallback = os.environ.get("CF_ASR_FALLBACK_MODEL", "@cf/openai/whisper-large-v3-turbo")
        self.language = os.environ.get("CF_ASR_LANGUAGE", "multi")        # nova-3: hi | en-IN | multi (mixed Hindi/English)
        self.timeout_s = float(os.environ.get("CF_ASR_TIMEOUT_S", "8"))
        self._client = httpx.AsyncClient(transport=transport, timeout=httpx.Timeout(self.timeout_s, connect=3))
        self.requests = self.failures = self.fallbacks = 0
        self.ms: deque[float] = deque(maxlen=200)
        self.audio_s = 0.0

    @property
    def configured(self) -> bool:
        return bool(self.account and self._token)

    def stats(self) -> dict:
        return {"engine": "cloudflare", "model": self.model, "fallback_model": self.fallback, "configured": self.configured, "requests": self.requests,
                "failures": self.failures, "fallbacks": self.fallbacks, "audio_minutes_today_est": round(self.audio_s / 60, 2), "ms": {"p50": _pct(self.ms, .5), "p95": _pct(self.ms, .95)}}

    async def partial(self, pcm: bytes) -> str:
        return ""

    async def final(self, pcm: bytes) -> tuple[str, str | None]:
        if not self.configured:
            raise SpeechError("Cloudflare ASR is not configured (CLOUDFLARE_ACCOUNT_ID / CLOUDFLARE_API_TOKEN)")
        if len(pcm) < 16_000 * 2 * 0.2:
            return "", None
        self.audio_s += len(pcm) / 32_000
        last: Exception | None = None
        for model in (self.model, self.fallback):
            if not model:
                continue
            for attempt in range(2):
                t0 = time.perf_counter()
                self.requests += 1
                try:
                    out = await self._run(model, pcm)
                    self.ms.append((time.perf_counter() - t0) * 1000)
                    return out
                except SpeechError as e:
                    last = e
                    self.failures += 1
                    log.warning("cf_asr model=%s attempt=%d: %s", model, attempt + 1, e)
                    if getattr(e, "fatal", False):
                        raise
                    if attempt == 0:
                        await asyncio.sleep(0.15)
            self.fallbacks += 1
        raise SpeechError(f"speech recognition failed on every Cloudflare model: {last}")

    async def _run(self, model: str, pcm: bytes) -> tuple[str, str | None]:
        url = f"{CF_API}/accounts/{self.account}/ai/run/{model}"
        h = {"Authorization": f"Bearer {self._token}"}
        try:
            if "nova" in model:
                r = await self._client.post(url, params={"language": self.language, "smart_format": "true"}, headers={**h, "Content-Type": "audio/wav"}, content=_wav(pcm))
            else:                                                          # whisper family: JSON with base64 audio
                body = {"audio": base64.b64encode(_wav(pcm)).decode(), "task": "transcribe"}
                if self.language not in ("multi", ""):
                    body["language"] = self.language.split("-")[0]
                r = await self._client.post(url, headers=h, json=body)
        except httpx.HTTPError as e:
            raise SpeechError(f"network error {type(e).__name__}") from e
        if r.status_code in (401, 403):
            err = SpeechError(f"Cloudflare rejected the credentials ({r.status_code})")
            err.fatal = True  # type: ignore[attr-defined]
            raise err
        if r.status_code != 200:
            raise SpeechError(f"Cloudflare answered {r.status_code}")
        try:
            res = r.json()["result"]
            if "results" in res:                                           # nova-3 (Deepgram shape)
                ch = res["results"]["channels"][0]
                return (ch["alternatives"][0].get("transcript") or "").strip(), ch.get("detected_language")
            return (res.get("text") or "").strip(), (res.get("transcription_info") or {}).get("language")
        except (KeyError, IndexError, ValueError, TypeError) as e:
            raise SpeechError("unexpected response shape") from e


class AzureTTS:
    """TTS protocol (app/realtime/tts_stream.py): PCM16LE mono 24 kHz per sentence."""

    HINDI_LANGS = ("hindi", "hinglish", "roman_hindi")

    def __init__(self, key: str | None = None, region: str | None = None, fallback: TTS | None = None, transport: httpx.AsyncBaseTransport | None = None):
        self._key = (key if key is not None else os.environ.get("AZURE_SPEECH_KEY", "")).strip()
        self.region = (region if region is not None else os.environ.get("AZURE_SPEECH_REGION", "centralindia")).strip()
        self.voice_hi = os.environ.get("AZURE_TTS_VOICE_HI", "hi-IN-SwaraNeural")
        self.voice_en = os.environ.get("AZURE_TTS_VOICE_EN", "en-IN-NeerjaNeural")
        self.rate = os.environ.get("AZURE_TTS_RATE", "-4%")                  # a touch slower than default: calmer, more conversational
        self.pause_sentence_ms = int(os.environ.get("AZURE_TTS_PAUSE_SENTENCE_MS", "260"))   # a short breath between sentences
        self.pause_comma_ms = int(os.environ.get("AZURE_TTS_PAUSE_COMMA_MS", "100"))        # and a smaller one at commas; 0 turns either off
        self.free_chars = float(os.environ.get("AZURE_TTS_MONTHLY_CHARS", "500000"))   # F0 free tier
        self.timeout_s = float(os.environ.get("AZURE_TTS_TIMEOUT_S", "6"))
        self.fallback = fallback
        self._client = httpx.AsyncClient(transport=transport, timeout=httpx.Timeout(self.timeout_s, connect=3))
        self._cache: OrderedDict[tuple, bytes] = OrderedDict()
        self.month = self._month()
        self.chars = 0
        self.requests = self.failures = self.cache_hits = self.fallbacks = 0
        self.warned = False
        self.ms: deque[float] = deque(maxlen=200)

    @staticmethod
    def _month() -> str:
        return datetime.now(timezone.utc).strftime("%Y-%m")

    @property
    def configured(self) -> bool:
        return bool(self._key and self.region)

    def stats(self) -> dict:
        if self.month != self._month():
            self.month, self.chars, self.warned = self._month(), 0, False
        return {"engine": "azure", "configured": self.configured, "region": self.region, "voice_hi": self.voice_hi, "voice_en": self.voice_en, "requests": self.requests,
                "failures": self.failures, "cache_hits": self.cache_hits, "fallbacks": self.fallbacks, "chars_this_month": self.chars,
                "free_chars": self.free_chars, "free_used_pct": round(100 * self.chars / self.free_chars, 1) if self.free_chars else None, "ms": {"p50": _pct(self.ms, .5), "p95": _pct(self.ms, .95)}}

    _SENT = re.compile(r"([।.?!]+)(\s+)")
    _COMMA = re.compile(r"([,:])(\s+)")

    def _paced(self, text: str) -> str:
        """Escaped text with short breathing pauses after sentences and commas, so she sounds like a person talking, not reading."""
        out = escape(text)
        if self.pause_sentence_ms > 0:
            out = self._SENT.sub(lambda m: f"{m.group(1)}<break time='{self.pause_sentence_ms}ms'/>{m.group(2)}", out)
        if self.pause_comma_ms > 0:
            out = self._COMMA.sub(lambda m: f"{m.group(1)}<break time='{self.pause_comma_ms}ms'/>{m.group(2)}", out)
        return out

    def _ssml(self, text: str, hindi: bool) -> str:
        voice, loc = (self.voice_hi, "hi-IN") if hindi else (self.voice_en, "en-IN")
        return f"<speak version='1.0' xml:lang='{loc}'><voice name='{voice}'><prosody rate='{self.rate}'>{self._paced(text)}</prosody></voice></speak>"

    async def synth(self, text: str, lang: str) -> bytes:
        hindi = lang in self.HINDI_LANGS
        if hindi:
            from ..speech import Normalizer  # noqa: PLC0415 - Hinglish -> Devanagari, which the hi-IN voices read best

            text = Normalizer().to_speech(text)[0]
        key = (hindi, text)
        if key in self._cache:
            self._cache.move_to_end(key)
            self.cache_hits += 1
            return self._cache[key]
        try:
            pcm = await self._call(text, hindi)
        except Exception as e:  # noqa: BLE001 - a voice failure must not kill the call's speaker task
            self.failures += 1
            log.error("azure_tts failed: %s", e)
            if self.fallback is not None:
                self.fallbacks += 1
                return await self.fallback.synth(text, lang)
            return bytes(int(RATE * 0.3) * 2)                               # 300 ms of silence rather than a dead speaker task
        self._cache[key] = pcm
        while len(self._cache) > 120:
            self._cache.popitem(last=False)
        return pcm

    async def _call(self, text: str, hindi: bool) -> bytes:
        if not self.configured:
            raise SpeechError("Azure Speech is not configured (AZURE_SPEECH_KEY / AZURE_SPEECH_REGION)")
        if self.month != self._month():
            self.month, self.chars, self.warned = self._month(), 0, False
        url = f"https://{self.region}.tts.speech.microsoft.com/cognitiveservices/v1"
        headers = {"Ocp-Apim-Subscription-Key": self._key, "Content-Type": "application/ssml+xml", "X-Microsoft-OutputFormat": "raw-24khz-16bit-mono-pcm", "User-Agent": "medoro-ai"}
        last: Exception | None = None
        for attempt in range(2):
            t0 = time.perf_counter()
            self.requests += 1
            try:
                r = await self._client.post(url, headers=headers, content=self._ssml(text, hindi).encode("utf-8"))
            except httpx.HTTPError as e:
                last = SpeechError(f"network error {type(e).__name__}")
            else:
                if r.status_code == 200 and r.content:
                    self.ms.append((time.perf_counter() - t0) * 1000)
                    self.chars += len(text)
                    if not self.warned and self.free_chars and self.chars >= 0.8 * self.free_chars:
                        self.warned = True
                        log.warning("azure_tts free tier: %d of %d characters used this month", self.chars, self.free_chars)
                    return r.content if len(r.content) % 2 == 0 else r.content[:-1]
                if r.status_code in (401, 403):
                    raise SpeechError(f"Azure rejected the key or region ({r.status_code})")
                if r.status_code == 429 and "quota" in r.text.lower():
                    raise SpeechError("Azure free quota exhausted for this month")
                last = SpeechError(f"Azure answered {r.status_code}")
                if r.status_code < 500 and r.status_code != 429:
                    raise last
            if attempt == 0:
                await asyncio.sleep(0.2)
        raise last or SpeechError("Azure failed")
