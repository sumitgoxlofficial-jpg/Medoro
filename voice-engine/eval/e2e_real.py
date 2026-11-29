"""End-to-end test of the live call with REAL models (Silero VAD, Whisper base+small routed, Kokoro ONNX) and the real session/policy.

A *synthetic* caller (Kokoro, a different voice from the assistant) speaks held-out employee utterances from the eval split into the
session as 16 kHz PCM frames. We record whether the assistant asked for the right tool with the right arguments, and the latency from
the end of the employee's speech (after the endpointer's own silence wait) to the first reply audio.

HONEST LIMITS: the caller is a clean synthetic voice, not a real accented speaker on a noisy phone line, so ASR accuracy here is an
upper bound for real use. It does show that the whole chain (VAD -> ASR -> language routing -> NLU -> tool -> reply -> TTS) works.

  python voice-engine/eval/e2e_real.py --models /tmp/scr/models --data data/medoro-voice/v2 --per-profile 15
"""
import argparse, asyncio, gzip, json, pathlib, random, resource, statistics, sys, time

ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "ai-service")); sys.path.insert(0, str(ROOT / "voice-engine"))
import numpy as np  # noqa: E402
from app.realtime.config import Settings  # noqa: E402
from app.realtime.factory import build_onnx  # noqa: E402
from app.realtime.backends.onnx_kokoro import OnnxKokoro  # noqa: E402
from app.realtime.policy import Policy  # noqa: E402
from app.realtime.session import Session  # noqa: E402
from app.realtime.tools import TOOLS  # noqa: E402
from app.speech import Normalizer  # noqa: E402

DATA = {k: {f: 3 for f in v["result"]} for k, v in TOOLS.items()}


def first_turn(rec):
    t = next(x for x in rec["turns"] if x["speaker"] == "employee" and x.get("text"))
    i = rec["turns"].index(t)
    calls = []
    for u in rec["turns"][i + 1:]:
        if u["speaker"] == "employee":
            break
        calls += [(c["name"], c["args"]) for c in u.get("tool_calls") or []]
    return t["text"], (t.get("nlu") or {}).get("intent"), calls


async def run_one(asr, tts, vad_factory, caller, norm, text, settings):
    sp, lg = norm.to_speech(text)
    pcm = caller.synth_sync(sp, "en" if lg == "en" else "hi")
    x = np.frombuffer(pcm, "<i2").astype(np.float32)
    x16 = np.interp(np.linspace(0, len(x) - 1, int(len(x) * 16 / 24)), np.arange(len(x)), x).astype("<i2")
    audio = np.concatenate([np.zeros(8000, "<i2"), x16, np.zeros(16000, "<i2")]).tobytes()
    got, first, t_end, requests = {"calls": [], "audio": 0, "heard": ""}, [None], [None], []

    async def send_json(m):
        if m["type"] == "tool_request":
            requests.append((m["name"], m["args"]))
            asyncio.get_running_loop().call_soon(lambda: asyncio.ensure_future(s.on_message({"type": "tool_result", "id": m["id"], "ok": True, "data": DATA[m["name"]]})))
        if m["type"] == "transcript" and not m.get("partial"):
            got["heard"] = m["text"]

    async def send_bytes(b):
        if first[0] is None:
            first[0] = time.perf_counter()

    s = Session(settings=settings, send_json=send_json, send_bytes=send_bytes, asr=asr, vad=vad_factory(), tts=tts, policy=Policy(), seed=1)
    await s.start()
    for i in range(0, len(audio), 1024):
        await s.on_audio(audio[i:i + 1024])
    t0 = time.perf_counter()
    for _ in range(600):
        await asyncio.sleep(0.05)
        if s.gen_task is not None and s.gen_task.done() and (s.speaker_task is None or s.speaker_task.done()):
            break
    await s.close()
    t_speech_end = s.metrics.t_speech_end or t0
    return got["heard"], requests, (first[0] - t_speech_end) * 1000 if first[0] else None, (s.metrics.t_final - t_speech_end) * 1000 if s.metrics.t_final else None


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--models", required=True); ap.add_argument("--data", required=True); ap.add_argument("--per-profile", type=int, default=15)
    ap.add_argument("--only"); ap.add_argument("--out"); a = ap.parse_args()
    asr, tts, vad = build_onnx(a.models, threads=4)
    caller = OnnxKokoro(pathlib.Path(a.models) / "kokoro-multi-lang-v1_0", voice="hf_beta", en_voice="af_bella", threads=4)
    norm = Normalizer(); rng = random.Random(5)
    pools = {}
    for p in sorted(pathlib.Path(a.data, "eval").glob("*.jsonl.gz")):
        for line in gzip.open(p, "rt", encoding="utf-8"):
            r = json.loads(line)
            t, intent, calls = first_turn(r)
            if intent and intent not in ("smalltalk",) and len(t.split()) >= 3:
                pools.setdefault(r["language_profile"], []).append((t, intent, calls))
    rows = []; settings = Settings(); t_all = time.time()
    for prof, pool in sorted(pools.items()):
        if a.only and prof != a.only:
            continue
        for text, intent, gold in rng.sample(pool, min(a.per_profile, len(pool))):
            heard, req, to_audio, to_final = asyncio.run(run_one(asr, tts, vad, caller, norm, text, settings))
            ok_tool = [(n, ar) for n, ar in req] == [(n, ar) for n, ar in gold] if gold else not req
            ok_name = [n for n, _ in req] == [n for n, _ in gold]
            rows.append(dict(profile=prof, said=text, heard=heard, gold=[g[0] for g in gold], got=[r[0] for r in req], tool_ok=ok_tool, name_ok=ok_name, to_audio_ms=to_audio, asr_ms=to_final))
            print(f"{prof[:8]:8} {'OK ' if ok_tool else ('~name' if ok_name else 'MISS')} | {text[:48]:48} | {heard[:48]:48} | {to_audio and int(to_audio)} ms", flush=True)
    summ = {"n": len(rows), "seconds": int(time.time() - t_all), "rss_mb_peak": resource.getrusage(resource.RUSAGE_SELF).ru_maxrss // 1024,
            "tool_call_exact_pct": round(100 * sum(r["tool_ok"] for r in rows) / len(rows), 1), "tool_name_pct": round(100 * sum(r["name_ok"] for r in rows) / len(rows), 1)}
    for prof in sorted(p for p in pools if not a.only or p == a.only):
        rs = [r for r in rows if r["profile"] == prof]
        la = [r["to_audio_ms"] for r in rs if r["to_audio_ms"]]
        summ[prof] = {"n": len(rs), "tool_exact_pct": round(100 * sum(r["tool_ok"] for r in rs) / len(rs), 1), "tool_name_pct": round(100 * sum(r["name_ok"] for r in rs) / len(rs), 1),
                      "speech_end_to_first_audio_ms": {"median": int(statistics.median(la)), "p90": int(sorted(la)[int(len(la) * 0.9) - 1])} if la else None,
                      "asr_final_ms_median": int(statistics.median([r["asr_ms"] for r in rs if r["asr_ms"]])) if rs else None}
    print(json.dumps(summ, indent=1))
    if a.out:
        pathlib.Path(a.out).write_text(json.dumps({"summary": summ, "rows": rows}, ensure_ascii=False, indent=1), "utf-8")


if __name__ == "__main__":
    main()
