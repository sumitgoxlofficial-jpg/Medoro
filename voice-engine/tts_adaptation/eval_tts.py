"""Objective TTS evaluation against the running ai-service `/tts` endpoint, plus a blind listening sheet.

  python -m tts_adaptation.eval_tts --url http://127.0.0.1:8088 --token $MEDORO_AI_TOKEN --out results/kokoro_hf_alpha [--asr base] [--voice hf_beta]

Measured: real-time factor (synthesis time / audio length), latency to the reply, and round-trip intelligibility. The audio is
transcribed by Faster-Whisper and compared to the intended text (CER/WER on normalised text): a *proxy* for pronunciation and
clarity that catches mispronounced Hinglish, swallowed numbers and wrong acronyms. It does not measure naturalness or accent:
for that, `listening_sheet.csv` is written (clips shuffled and named by id, system hidden) for native listeners; aggregate with mos.py.
No result is reported unless it was measured; missing pieces (no ASR installed, no listeners) are reported as "not measured".
"""
from __future__ import annotations

import argparse
import base64
import csv
import io
import json
import pathlib
import random
import re
import time
import wave

import httpx

HERE = pathlib.Path(__file__).parent
_NORM = re.compile(r"[^\wऀ-ॿ]+")


def norm(s: str) -> str:
    return _NORM.sub(" ", s.lower()).strip()


def edit_distance(a, b) -> int:
    prev = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        cur = [i]
        for j, y in enumerate(b, 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (x != y)))
        prev = cur
    return prev[-1]


def cer(ref: str, hyp: str) -> float:
    r, h = norm(ref).replace(" ", ""), norm(hyp).replace(" ", "")
    return edit_distance(r, h) / max(1, len(r))


def wer(ref: str, hyp: str) -> float:
    r, h = norm(ref).split(), norm(hyp).split()
    return edit_distance(r, h) / max(1, len(r))


def wav_seconds(b: bytes) -> float:
    with wave.open(io.BytesIO(b)) as w:
        return w.getnframes() / w.getframerate()


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", required=True); ap.add_argument("--token", required=True); ap.add_argument("--out", required=True)
    ap.add_argument("--voice"); ap.add_argument("--asr", default="", help="Faster-Whisper model name for round-trip intelligibility (e.g. base); empty = skip")
    ap.add_argument("--limit", type=int, default=0); ap.add_argument("--seed", type=int, default=3)
    a = ap.parse_args()
    out = pathlib.Path(a.out); (out / "clips").mkdir(parents=True, exist_ok=True)
    sets = json.loads((HERE / "test_set.json").read_text("utf-8"))
    asr = None
    if a.asr:
        from faster_whisper import WhisperModel  # noqa: PLC0415
        asr = WhisperModel(a.asr, device="cpu", compute_type="int8")
    rows = []
    items = [(g, i, t) for g, ts in sets.items() for i, t in enumerate(ts)]
    if a.limit:
        items = items[: a.limit]
    with httpx.Client(timeout=120, headers={"authorization": f"Bearer {a.token}"}) as c:
        for g, i, text in items:
            body = {"text": text, **({"voice": a.voice} if a.voice else {})}
            t0 = time.perf_counter()
            r = c.post(f"{a.url}/tts", json=body); r.raise_for_status()
            lat = time.perf_counter() - t0
            wav = base64.b64decode(r.json()["audio_b64"]); dur = wav_seconds(wav)
            cid = f"{g}-{i:02d}"; (out / "clips" / f"{cid}.wav").write_bytes(wav)
            row = {"id": cid, "group": g, "text": text, "audio_s": round(dur, 2), "latency_s": round(lat, 2), "rtf": round(lat / dur, 3) if dur else None, "cached": r.json().get("cached")}
            if asr:
                segs, _ = asr.transcribe(str(out / "clips" / f"{cid}.wav"), beam_size=1, condition_on_previous_text=False)
                hyp = " ".join(s.text for s in segs); row.update(heard=hyp, cer=round(cer(text, hyp), 3), wer=round(wer(text, hyp), 3))
            rows.append(row)
    (out / "results.json").write_text(json.dumps(rows, ensure_ascii=False, indent=1), "utf-8")
    summ: dict = {}
    for g in sorted({r["group"] for r in rows}):
        rs = [r for r in rows if r["group"] == g and not r["cached"]]
        if not rs: continue
        summ[g] = {"n": len(rs), "median_rtf": sorted(r["rtf"] for r in rs)[len(rs) // 2], "median_latency_s": sorted(r["latency_s"] for r in rs)[len(rs) // 2]}
        if asr: summ[g].update(mean_cer=round(sum(r["cer"] for r in rs) / len(rs), 3), mean_wer=round(sum(r["wer"] for r in rs) / len(rs), 3))
    summ["_asr_roundtrip"] = "measured" if asr else "not measured (pass --asr base)"
    summ["_naturalness_mos"] = "not measured (needs listeners: fill listening_sheet.csv, then mos.py)"
    (out / "summary.json").write_text(json.dumps(summ, indent=1), "utf-8")
    ids = [r["id"] for r in rows]; random.Random(a.seed).shuffle(ids)
    with open(out / "listening_sheet.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f); w.writerow(["clip", "listener", "naturalness_1to5", "pronunciation_1to5", "accent_indian_1to5", "rhythm_prosody_1to5", "pacing_1to5", "notes"])
        for cid in ids: w.writerow([f"clips/{cid}.wav", "", "", "", "", "", "", ""])
    print(json.dumps(summ, indent=1))


if __name__ == "__main__":
    main()
