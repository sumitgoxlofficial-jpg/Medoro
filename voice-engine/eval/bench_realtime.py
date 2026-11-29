"""Measures the software overhead of the realtime engine WITHOUT any speech model: NLU/policy cost per utterance, end-to-end
WebSocket turn latency with instant fake ASR/TTS, barge-in cancellation latency, and process memory growth over many turns.

These numbers are what *this code* adds. They say nothing about Whisper, Kokoro or an LLM, whose latency must be measured on the
target machine (ai-service/scripts/benchmark_tts.py, tts_adaptation/eval_tts.py, training/eval_llm.py). Never add them together by hand.

  python voice-engine/eval/bench_realtime.py [--turns 300]
"""
import argparse, asyncio, json, os, pathlib, platform, resource, statistics, sys, time

ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "ai-service"))
import numpy as np  # noqa: E402
from app.realtime import nlu  # noqa: E402
from app.realtime.asr import ScriptedASR  # noqa: E402
from app.realtime.config import Settings  # noqa: E402
from app.realtime.policy import Policy  # noqa: E402
from app.realtime.session import Session  # noqa: E402
from app.realtime.tts_stream import FakeTTS  # noqa: E402
from app.realtime.vad import EnergyVAD  # noqa: E402

LINES = ["Mera leave balance check karna", "Aur sick leave?", "Kal ka attendance missing hai", "Salary kab tak credit ho jayegi", "Nahi, mera matlab last month", "Mere tasks kya hain", "English mein batao", "Thoda short mein", "Agli holiday kab hai", "Leave apply karna hai"]
SPEECH = np.random.default_rng(1).normal(0, 6000, 512).astype("<i2").tobytes(); QUIET = bytes(1024)
DATA = {k: {f: 3 for f in v["result"]} for k, v in json.loads((ROOT / "voice-engine/schema/tools.json").read_text())["tools"].items()}


def rss_mb():
    return int(next(l for l in open("/proc/self/status") if l.startswith("VmRSS")).split()[1]) / 1024


async def one_session(turns):
    out, lat, barge = [], [], []
    t_end = {}

    async def send_json(m):
        out.append((time.perf_counter(), m))
        if m["type"] == "tool_request":
            asyncio.get_running_loop().call_soon(lambda: asyncio.ensure_future(s.on_message({"type": "tool_result", "id": m["id"], "ok": True, "data": DATA[m["name"]]})))

    async def send_bytes(b):
        out.append((time.perf_counter(), {"type": "audio"}))

    s = Session(settings=Settings(), send_json=send_json, send_bytes=send_bytes, asr=ScriptedASR([LINES[i % len(LINES)] for i in range(turns)]), vad=EnergyVAD(), tts=FakeTTS(ms_per_char=20), policy=Policy(), seed=1)
    await s.start()
    for i in range(turns):
        n0 = len(out)
        for _ in range(12): await s.on_audio(SPEECH)
        t0 = None
        for _ in range(24):
            await s.on_audio(QUIET)
            if t0 is None and s.metrics.t_speech_end: t0 = s.metrics.t_speech_end
        for _ in range(400):
            await asyncio.sleep(0.002)
            if any(m["type"] == "audio" for _, m in out[n0:]) and (s.gen_task is None or s.gen_task.done()): break
        a = next((t for t, m in out[n0:] if m["type"] == "audio"), None)
        if a and t0: lat.append((a - t0) * 1000)
        # barge-in: talk over the reply that is still playing (the fake audio is longer than this)
        if i % 5 == 0:
            await s.on_message({"type": "text", "text": "Mera leave balance check karna"}); await asyncio.sleep(0.05)
            t1 = time.perf_counter(); await s.interrupt("bench"); barge.append((time.perf_counter() - t1) * 1000)
    await s.close()
    return lat, barge, s.stats


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--turns", type=int, default=300); a = ap.parse_args()
    t = []
    for _ in range(20): 
        for l in LINES:
            t0 = time.perf_counter(); nlu.parse(l); t.append((time.perf_counter() - t0) * 1e6)
    r0 = rss_mb()
    lat, barge, stats = asyncio.run(one_session(a.turns))
    q = lambda v, p: round(sorted(v)[int(len(v) * p) - 1], 2) if v else None
    res = {"machine": f"{platform.processor() or platform.machine()} · {os.cpu_count()} cores · Python {platform.python_version()}",
           "scope": "software overhead only: fake ASR/TTS, energy VAD; NO Whisper/Kokoro/LLM",
           "nlu_parse_us": {"median": round(statistics.median(t), 1), "p95": q(t, 0.95)},
           "turn_speech_end_to_first_audio_ms": {"n": len(lat), "median": q(lat, 0.5), "p95": q(lat, 0.95)},
           "interrupt_cancel_ms": {"n": len(barge), "median": q(barge, 0.5), "p95": q(barge, 0.95)},
           "rss_mb_before": round(r0, 1), "rss_mb_after": round(rss_mb(), 1), "turns": a.turns, "interruptions": stats["interruptions"]}
    print(json.dumps(res, indent=1))


if __name__ == "__main__":
    main()
