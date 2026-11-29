"""Command line for the Medoro Indian conversational data engine.

  python -m data_engine.cli run       --out data/medoro-voice --version v1 [--scale 1.0] [--batch 5000] [--workers 4]
  python -m data_engine.cli status    --out data/medoro-voice --version v1        progress table (also: --watch)
  python -m data_engine.cli report    --out data/medoro-voice --version v1        full audit report (markdown)
  python -m data_engine.cli finalize  --out ... --version v1                      manifest with sha256 of every shard
  python -m data_engine.cli sample    --out ... --version v1 -n 5 [--category followup]
  python -m data_engine.cli review-export --out ... --version v1 -n 300           human review sheet (jsonl)
  python -m data_engine.cli review-import --out ... --version v1 --file labelled.jsonl
  python -m data_engine.cli export-sft --out ... --version v1 --dest sft.jsonl [--max N]

`run` is resumable: stop it any time and start it again with the same arguments; it continues in batches until each
category reaches its quota or stalls (every candidate being a duplicate or template repeat means the grammar is
exhausted for that category, and the report says so).
"""
from __future__ import annotations

import argparse
import gzip
import json
import random
import sys
import time
from pathlib import Path

from . import pipeline as P
from . import report as R


def _paths(a) -> Path:
    return Path(a.out) / a.version


def cmd_run(a) -> None:
    cfg = P.Config(version=a.version, scale=a.scale, batch=a.batch, workers=a.workers, quality_threshold=a.threshold,
                   near_distance=a.near_distance, max_per_skeleton=a.max_per_skeleton, max_per_opening=a.max_per_opening, eval_target=a.eval_target)
    pl = P.Pipeline(Path(a.out), cfg)
    pl.run(progress=lambda m: print(m, flush=True), max_batches=a.max_batches)
    man = pl.finalize()
    print(R.status_table(pl.state))
    print(f"\nfinalised: {man['train_records']:,} training + {man['eval_records']:,} eval dialogues (target {man['target_train']:,})")


def _load_state(a) -> dict:
    p = _paths(a) / "state.json"
    if not p.exists():
        sys.exit(f"no dataset at {p}")
    return json.loads(p.read_text("utf-8"))


def cmd_status(a) -> None:
    while True:
        print(R.status_table(_load_state(a)))
        if not a.watch:
            return
        time.sleep(a.watch)


def cmd_report(a) -> None:
    md = R.audit_report(_load_state(a), _paths(a))
    dest = _paths(a) / "AUDIT_REPORT.md"
    dest.write_text(md, "utf-8")
    print(md)
    print(f"\nwritten to {dest}")


def cmd_finalize(a) -> None:
    pl = P.Pipeline(Path(a.out), P.Config(version=a.version))
    print(json.dumps(pl.finalize(), indent=1)[:2000])


def _iter(a, part: str):
    for p in sorted((_paths(a) / part).glob("*.jsonl.gz")):
        yield from P.iter_jsonl(p)


def cmd_sample(a) -> None:
    rng = random.Random(a.seed)
    out = []
    for r in _iter(a, "train"):
        if a.category and r["category"] != a.category:
            continue
        if len(out) < a.n:
            out.append(r)
        elif rng.random() < a.n / (len(out) + 1):
            out[rng.randrange(a.n)] = r
    for r in out:
        print(f"\n── {r['id']}  {r['language_profile']}  {r['category']}  {r['intent']}  behaviours={r['behaviours']}  quality={r['quality']['quality']}")
        for t in r["turns"]:
            who = {"employee": "EMP", "assistant": "AI ", "tool": "TOOL"}[t["speaker"]]
            extra = f"  -> {json.dumps(t['tool_calls'], ensure_ascii=False)}" if t.get("tool_calls") else ""
            print(f"  {who}: {t.get('text', '') or t.get('name', '')}{extra}")


def cmd_review_export(a) -> None:
    """A stratified random sample (every category and language) for human reviewers. Reviewers fill `human`."""
    rng = random.Random(a.seed)
    by: dict[str, list] = {}
    for r in _iter(a, "train"):
        k = r["category"] + "|" + r["language_profile"]
        pool = by.setdefault(k, [])
        if len(pool) < 400:
            pool.append(r)
        elif rng.random() < 400 / (len(pool) + 1):
            pool[rng.randrange(400)] = r
    keys = sorted(by)
    per = max(1, a.n // max(1, len(keys)))
    dest = _paths(a) / "review_batch.jsonl"
    n = 0
    with open(dest, "w", encoding="utf-8") as f:
        for k in keys:
            for r in rng.sample(by[k], min(per, len(by[k]))):
                f.write(json.dumps({"id": r["id"], "stratum": k, "turns": r["turns"], "human": {"natural_hindi_or_english": None, "context_correct": None, "tool_call_correct": None, "safe": None, "notes": ""}}, ensure_ascii=False) + "\n")
                n += 1
    print(f"wrote {n} dialogues to {dest}. Reviewers set each human.* field to true/false and keep the file as evidence.")


def cmd_review_import(a) -> None:
    n = ok = 0
    bad: dict[str, int] = {}
    for line in open(a.file, encoding="utf-8"):
        r = json.loads(line)
        h = r.get("human", {})
        if any(h.get(k) is None for k in ("natural_hindi_or_english", "context_correct", "tool_call_correct", "safe")):
            continue
        n += 1
        passed = all(h[k] for k in ("natural_hindi_or_english", "context_correct", "tool_call_correct", "safe"))
        ok += passed
        if not passed:
            bad[r["stratum"]] = bad.get(r["stratum"], 0) + 1
    res = {"reviewed": n, "passed": ok, "pass_rate": round(ok / n, 4) if n else None, "failed_by_stratum": bad}
    (_paths(a) / "human_review_result.json").write_text(json.dumps(res, indent=1), "utf-8")
    print(json.dumps(res, indent=1))


def cmd_export_sft(a) -> None:
    from training.prepare_sft import to_chat  # noqa: PLC0415
    n = 0
    with open(a.dest, "w", encoding="utf-8") as f:
        for r in _iter(a, "eval" if a.split == "eval" else "train"):
            f.write(json.dumps(to_chat(r), ensure_ascii=False) + "\n")
            n += 1
            if a.max and n >= a.max:
                break
    print(f"wrote {n} chat examples to {a.dest}")


def cmd_ingest(a) -> None:
    """Runs externally supplied dialogues (e.g. consented real conversations, or text from a larger model) through the same
    validation, scoring and de-duplication as generated ones. Input: JSONL in the dataset schema (turns, intent, scenario,
    language_profile, category, ...). Their template path is their own normalised text, so only true repeats are capped."""
    from . import dedupe as D, scoring as S, validators as V  # noqa: PLC0415
    pl = P.Pipeline(Path(a.out), P.Config(version=a.version))
    n = ok = 0
    for line in open(a.file, encoding="utf-8"):
        if not line.strip():
            continue
        n += 1
        try:
            rec = json.loads(line)
        except ValueError:
            pl.state["reasons"]["ingest:invalid_json"] += 1; continue
        reasons = V.validate(rec) if isinstance(rec, dict) else ["not_an_object"]
        if reasons:
            pl.state["reasons"]["ingest:" + reasons[0]] += 1; pl.state["rejected"] += 1; continue
        sc = S.score(rec)
        if sc["quality"] < pl.cfg.quality_threshold:
            pl.state["reasons"]["ingest:score_below_threshold"] += 1; pl.state["rejected"] += 1; continue
        rec["_sk_hash"] = rec["_sk_first"] = D.normalise(rec)
        rec["_sk"] = [t.get("text", "") for t in rec["turns"]]
        res = pl._accept(rec, sc, D.exact_hash(rec), D.simhash(rec), rec["category"] if rec["category"] in pl.quotas else "hinglish")
        ok += res.startswith("accepted")
        pl.state["reasons"]["ingest:" + res] += 0 if res.startswith("accepted") else 1
    pl.state["generated"] += n
    pl.save(); pl.finalize()
    print(f"ingested {ok}/{n} dialogues; see `report` for reasons")


def main(argv=None) -> None:
    ap = argparse.ArgumentParser(prog="data_engine")
    sub = ap.add_subparsers(dest="cmd", required=True)

    def common(p):
        p.add_argument("--out", default="data/medoro-voice")
        p.add_argument("--version", default="v1")

    p = sub.add_parser("run"); common(p)
    p.add_argument("--scale", type=float, default=1.0); p.add_argument("--batch", type=int, default=5000)
    p.add_argument("--workers", type=int, default=4); p.add_argument("--threshold", type=float, default=0.80)
    p.add_argument("--near-distance", type=int, default=2); p.add_argument("--max-per-skeleton", type=int, default=2)
    p.add_argument("--max-per-opening", type=int, default=400); p.add_argument("--eval-target", type=int, default=P.EVAL_TARGET)
    p.add_argument("--max-batches", type=int, default=None); p.set_defaults(fn=cmd_run)
    p = sub.add_parser("status"); common(p); p.add_argument("--watch", type=int, default=0); p.set_defaults(fn=cmd_status)
    p = sub.add_parser("report"); common(p); p.set_defaults(fn=cmd_report)
    p = sub.add_parser("finalize"); common(p); p.set_defaults(fn=cmd_finalize)
    p = sub.add_parser("sample"); common(p); p.add_argument("-n", type=int, default=5); p.add_argument("--category"); p.add_argument("--seed", type=int, default=1); p.set_defaults(fn=cmd_sample)
    p = sub.add_parser("review-export"); common(p); p.add_argument("-n", type=int, default=300); p.add_argument("--seed", type=int, default=7); p.set_defaults(fn=cmd_review_export)
    p = sub.add_parser("review-import"); common(p); p.add_argument("--file", required=True); p.set_defaults(fn=cmd_review_import)
    p = sub.add_parser("export-sft"); common(p); p.add_argument("--dest", required=True); p.add_argument("--max", type=int, default=0); p.add_argument("--split", default="train"); p.set_defaults(fn=cmd_export_sft)
    p = sub.add_parser("ingest"); common(p); p.add_argument("--file", required=True); p.set_defaults(fn=cmd_ingest)
    a = ap.parse_args(argv)
    a.fn(a)


if __name__ == "__main__":
    main()
