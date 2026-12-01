"""Live check of the cloud voice (Azure) and cloud speech recognition (Cloudflare) with Hindi / Hinglish.

  export AZURE_SPEECH_KEY=...  AZURE_SPEECH_REGION=centralindia
  export CLOUDFLARE_ACCOUNT_ID=...  CLOUDFLARE_API_TOKEN=...
  python scripts/bench_speech.py [-n 3] [--langs multi,hi,en-IN] [--save out_dir]

1. Synthesises Naina-style Hinglish sentences with Azure (time to the whole sentence's audio, p50/p95).
2. Resamples that audio to 16 kHz and sends it to Cloudflare Nova-3 for each language setting, so you see which CF_ASR_LANGUAGE
   transcribes Hindi best and how long recognition takes. (Synthetic speech is easier than a phone line: real callers will score lower.)
Keys are read from the environment only and never printed.
"""
from __future__ import annotations

import argparse
import asyncio
import os
import statistics
import sys
import time
import wave
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.realtime.cloud_speech import AzureTTS, CloudflareASR  # noqa: E402

SENTENCES = [
    ("hinglish", "Haan ji, aapke paas saat leaves bachi hain."),
    ("hinglish", "Kal ka attendance missing hai, kya main correction request daal doon?"),
    ("hinglish", "Salary paanch tareekh ko credit hogi, payslip app mein mil jayegi."),
    ("hindi", "आपकी छुट्टी मंज़ूर हो गई है।"),
    ("english", "Your leave request has been approved."),
]


def to16k(pcm24: bytes) -> bytes:
    a = np.frombuffer(pcm24, "<i2").astype(np.float32)
    idx = np.linspace(0, len(a) - 1, int(len(a) * 16000 / 24000))
    return np.interp(idx, np.arange(len(a)), a).astype("<i2").tobytes()


async def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("-n", type=int, default=2, help="repeats per sentence")
    ap.add_argument("--langs", default="multi,hi")
    ap.add_argument("--save", default="")
    a = ap.parse_args()
    tts = AzureTTS()
    if not tts.configured:
        sys.exit("set AZURE_SPEECH_KEY (and AZURE_SPEECH_REGION)")
    tts.fallback = None
    t_ms, audio = [], {}
    for lang, text in SENTENCES:
        for i in range(a.n):
            tts._cache.clear()
            t0 = time.perf_counter()
            pcm = await tts._call(text if lang == "english" else __import__("app.speech", fromlist=["Normalizer"]).Normalizer().to_speech(text)[0], lang != "english")
            t_ms.append((time.perf_counter() - t0) * 1000)
            audio[text] = pcm
        print(f"[{lang}] {text!r}: {len(pcm) / 48000:.1f}s audio")
        if a.save:
            Path(a.save).mkdir(parents=True, exist_ok=True)
            with wave.open(str(Path(a.save) / f"{abs(hash(text)) % 10**6}.wav"), "wb") as w:
                w.setnchannels(1), w.setsampwidth(2), w.setframerate(24000), w.writeframes(pcm)
    q = lambda xs, p: sorted(xs)[min(len(xs) - 1, int(len(xs) * p))]  # noqa: E731
    print(f"\nAzure TTS ms to full sentence: p50={statistics.median(t_ms):.0f} p95={q(t_ms, .95):.0f} min={min(t_ms):.0f}   chars used: {tts.stats()['chars_this_month']}")
    if not CloudflareASR().configured:
        print("(set CLOUDFLARE_* to also test recognition)")
        return
    for lang in a.langs.split(","):
        os.environ["CF_ASR_LANGUAGE"] = lang
        asr, ms = CloudflareASR(), []
        print(f"\n--- Nova-3 language={lang}")
        for (_, text), pcm in zip(SENTENCES, [audio[t] for _, t in SENTENCES]):
            t0 = time.perf_counter()
            got, det = await asr.final(to16k(pcm))
            ms.append((time.perf_counter() - t0) * 1000)
            print(f"  said: {text}\n  heard[{det}]: {got}")
        print(f"  recognition ms p50={statistics.median(ms):.0f} p95={q(ms, .95):.0f}")


asyncio.run(main())
