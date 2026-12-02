"""Cloudflare ASR + Azure TTS clients: request shape, fallback, failure handling, quota counters, key hygiene. No network."""
import asyncio
import io
import json
import wave

import httpx
import pytest

from app.realtime.cloud_speech import AzureTTS, CloudflareASR, SpeechError
from app.realtime.tts_stream import FakeTTS

KEY = "AZURE_SECRET_KEY_123"
TOKEN = "cfut_SECRET_TOKEN"
PCM = bytes(16_000 * 2)                                  # 1 s of silence @16 kHz


def nova(text, lang="hi"):
    return {"result": {"results": {"channels": [{"detected_language": lang, "alternatives": [{"transcript": text}]}]}}}


def asr(handler, **kw):
    return CloudflareASR("acc", TOKEN, transport=httpx.MockTransport(handler))


def test_asr_nova3_sends_wav_with_language_and_parses_text():
    seen = {}

    def h(req):
        seen.update(url=str(req.url), auth=req.headers["authorization"], ct=req.headers["content-type"], body=req.content)
        return httpx.Response(200, json=nova("mera leave balance batao"))
    text, lang = asyncio.run(asr(h).final(PCM))
    assert text == "mera leave balance batao" and lang == "hi"
    assert "/accounts/acc/ai/run/@cf/deepgram/nova-3" in seen["url"] and "language=multi" in seen["url"]
    assert seen["auth"] == f"Bearer {TOKEN}" and seen["ct"] == "audio/wav"
    with wave.open(io.BytesIO(seen["body"])) as w:
        assert (w.getframerate(), w.getnchannels(), w.getsampwidth()) == (16000, 1, 2)


def test_asr_falls_back_to_whisper_when_nova_fails():
    models = []

    def h(req):
        models.append(str(req.url).split("/run/")[1].split("?")[0])
        if "nova" in models[-1]:
            return httpx.Response(503, json={})
        assert json.loads(req.content)["audio"]
        return httpx.Response(200, json={"result": {"text": "kal ka leave", "transcription_info": {"language": "hi"}}})
    a = asr(h)
    assert asyncio.run(a.final(PCM)) == ("kal ka leave", "hi")
    assert models == ["@cf/deepgram/nova-3", "@cf/deepgram/nova-3", "@cf/openai/whisper-large-v3-turbo"] and a.stats()["fallbacks"] == 1


def test_asr_all_fail_raises_without_leaking_token():
    with pytest.raises(SpeechError) as e:
        asyncio.run(asr(lambda r: httpx.Response(500, json={})).final(PCM))
    assert TOKEN not in str(e.value)


def test_asr_auth_error_is_immediate():
    n = []

    def h(req):
        n.append(1)
        return httpx.Response(403, json={})
    with pytest.raises(SpeechError):
        asyncio.run(asr(h).final(PCM))
    assert len(n) == 1


def test_asr_ignores_blips_and_never_returns_partials():
    a = asr(lambda r: pytest.fail("must not call the API"))
    assert asyncio.run(a.final(bytes(100))) == ("", None) and asyncio.run(a.partial(PCM)) == ""


def tts(handler, **kw):
    return AzureTTS(KEY, "centralindia", transport=httpx.MockTransport(handler), **kw)


def test_tts_hindi_sends_devanagari_ssml_hi_voice_and_counts_chars():
    seen = {}

    def h(req):
        seen.update(url=str(req.url), key=req.headers["ocp-apim-subscription-key"], fmt=req.headers["x-microsoft-outputformat"], body=req.content.decode())
        return httpx.Response(200, content=bytes(2400))
    t = tts(h)
    pcm = asyncio.run(t.synth("Haan ji, aapke paas 9 leaves hain.", "hinglish"))
    assert len(pcm) == 2400 and seen["url"] == "https://centralindia.tts.speech.microsoft.com/cognitiveservices/v1"
    assert seen["key"] == KEY and seen["fmt"] == "raw-24khz-16bit-mono-pcm"
    assert "hi-IN-SwaraNeural" in seen["body"] and "आपके" in seen["body"] and "9" not in seen["body"]   # numbers spoken as words
    s = t.stats()
    assert s["chars_this_month"] > 0 and KEY not in json.dumps(s)


def test_tts_english_uses_en_in_voice_and_escapes_xml():
    seen = {}

    def h(req):
        seen["b"] = req.content.decode()
        return httpx.Response(200, content=bytes(100))
    asyncio.run(tts(h).synth("Tom & Jerry <ok>", "english"))
    assert "en-IN-NeerjaNeural" in seen["b"] and "Tom &amp; Jerry &lt;ok&gt;" in seen["b"]


def test_tts_repeated_phrase_is_cached_and_costs_nothing_twice():
    n = []

    def h(req):
        n.append(1)
        return httpx.Response(200, content=bytes(100))
    t = tts(h)
    for _ in range(3):
        asyncio.run(t.synth("Namaste", "english"))
    assert len(n) == 1 and t.stats()["cache_hits"] == 2


def test_tts_retries_once_on_5xx():
    n = []

    def h(req):
        n.append(1)
        return httpx.Response(503) if len(n) == 1 else httpx.Response(200, content=bytes(100))
    assert len(asyncio.run(tts(h).synth("ok", "english"))) == 100 and len(n) == 2


def test_tts_failure_uses_local_fallback_voice():
    fb = FakeTTS()
    pcm = asyncio.run(tts(lambda r: httpx.Response(403), fallback=fb).synth("Namaste", "english"))
    assert fb.spoken == ["Namaste"] and len(pcm) > 0


def test_tts_failure_without_fallback_returns_silence_not_an_exception():
    pcm = asyncio.run(tts(lambda r: httpx.Response(500)).synth("Namaste", "english"))
    assert len(pcm) == 14400 and set(pcm) == {0}                         # 300 ms @24 kHz, 16-bit


def test_tts_unconfigured_never_raises():
    assert len(asyncio.run(AzureTTS("", "").synth("x", "english"))) > 0


def test_tts_ssml_has_short_breathing_pauses_and_a_calm_pace():
    seen = {}

    def h(req):
        seen["b"] = req.content.decode()
        return httpx.Response(200, content=bytes(100))
    t = tts(h)
    asyncio.run(t.synth("Hello Rahul ji, namaste. I am Naina, an AI assistant. Do you have a minute?", "english"))
    b = seen["b"]
    assert "<break time='260ms'/>" in b and "<break time='100ms'/>" in b      # after sentences and after the comma
    assert "rate='-4%'" in b
    assert "Do you have a minute?" in b and b.count("<break") == 4          # two commas + two sentence ends; none after the last sentence
    assert t._paced("It costs 9.5 rupees") == "It costs 9.5 rupees"
