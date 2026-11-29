"""Aggregates filled listening sheets: mean opinion score with a 95% confidence interval per criterion.

  python -m tts_adaptation.mos results/a/listening_sheet.csv results/b/listening_sheet.csv
Needs at least 5 listeners per system to mean anything; the script says so when it doesn't.
"""
import csv
import math
import statistics
import sys

CRIT = ["naturalness_1to5", "pronunciation_1to5", "accent_indian_1to5", "rhythm_prosody_1to5", "pacing_1to5"]


def summarise(path: str) -> dict:
    rows = [r for r in csv.DictReader(open(path, encoding="utf-8")) if r.get("listener")]
    out = {"file": path, "listeners": len({r["listener"] for r in rows}), "ratings": len(rows)}
    for c in CRIT:
        v = [float(r[c]) for r in rows if r.get(c) not in (None, "")]
        if len(v) > 1:
            sd = statistics.stdev(v); out[c] = {"mean": round(statistics.mean(v), 2), "ci95": round(1.96 * sd / math.sqrt(len(v)), 2), "n": len(v)}
    if out["listeners"] < 5:
        out["warning"] = "fewer than 5 listeners: not meaningful"
    return out


if __name__ == "__main__":
    for p in sys.argv[1:]:
        print(summarise(p))
