"""Measure Workers AI latency for the live-call brain, per model, with real streaming.

  CLOUDFLARE_ACCOUNT_ID=... CLOUDFLARE_API_TOKEN=... python scripts/bench_cloudflare.py [-n 8] [--models a,b,c]

Reports time-to-first-token (what the caller waits before Naina starts speaking) and total time, p50/p95, plus sample replies so
Hinglish quality can be judged by a human. Run it FROM the machine that will serve calls: the network path is part of the result.
"""
from __future__ import annotations

import argparse
import asyncio
import statistics
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.realtime.cloudflare_ai import CFConfig, CloudflareAI  # noqa: E402

SYSTEM = (Path(__file__).resolve().parents[1] / "app/realtime/data/system_prompt.txt").read_text("utf-8") + "\nContext: HR assistant on a phone call. Reply in Hinglish."
PROMPTS = [
    "Mera kal ka leave approve ho gaya kya?",
    "Yaar aaj office aane mein late ho jaunga, traffic bahut hai, kya karun?",
    "Salary slip kab milegi, thoda samjhao na.",
    "Can you explain the leave policy ek baar simple words mein?",
    "Mujhe ghar se kaam karna hai do din, kaise apply karun?",
    "Thank you, bas itna hi tha.",
]


async def one(model: str, prompt: str):
    cf = CloudflareAI(CFConfig(models=[model], retries=0))
    t0, ttft, text = time.perf_counter(), None, ""
    try:
        async for t in cf.stream([{"role": "system", "content": SYSTEM}, {"role": "user", "content": prompt}]):
            if ttft is None:
                ttft = (time.perf_counter() - t0) * 1000
            text += t
    except Exception as e:  # noqa: BLE001
        return None, None, f"ERR {type(e).__name__}: {e}", cf.stats()
    return ttft, (time.perf_counter() - t0) * 1000, text.strip(), cf.stats()


async def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("-n", type=int, default=6)
    ap.add_argument("--models", default=",".join(CFConfig().models))
    a = ap.parse_args()
    if not CFConfig().configured:
        sys.exit("set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN")
    for model in [m for m in a.models.split(",") if m]:
        ttfts, totals, neurons, errs, samples = [], [], 0.0, 0, []
        await one(model, "hi")                                           # warm the connection / model, not counted
        for i in range(a.n):
            ttft, total, text, st = await one(model, PROMPTS[i % len(PROMPTS)])
            if ttft is None:
                errs += 1
                samples.append((PROMPTS[i % len(PROMPTS)], text))
                continue
            ttfts.append(ttft), totals.append(total), samples.append((PROMPTS[i % len(PROMPTS)], text))
            neurons += st["neurons_today"]
        print(f"\n=== {model}  ok={len(ttfts)} err={errs}")
        if ttfts:
            q = lambda xs, p: sorted(xs)[min(len(xs) - 1, int(len(xs) * p))]  # noqa: E731
            print(f"TTFT ms  p50={statistics.median(ttfts):.0f} p95={q(ttfts, .95):.0f} min={min(ttfts):.0f}   total ms p50={statistics.median(totals):.0f} p95={q(totals, .95):.0f}   neurons/reply~{neurons / len(ttfts):.2f}")
        for p, t in samples[:4]:
            print(f"  > {p}\n    {t[:220]}")


asyncio.run(main())
