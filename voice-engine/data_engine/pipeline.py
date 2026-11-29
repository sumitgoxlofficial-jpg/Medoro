"""Batch pipeline: generate -> validate -> score -> dedupe -> export, resumable, with an audit trail.

Layout of an output directory (`<out>/<version>/`):
  train/part-00000.jsonl.gz ...   accepted training dialogues (50k per shard)
  eval/eval.jsonl.gz              held-out evaluation dialogues. Their opening template paths never occur in train.
  state.json                      counters, quotas, per-category progress, rejection reasons (this is the single truth)
  dedupe.pkl                      resumable duplicate / template-repeat state
  rejected.sample.jsonl           the first 3,000 rejected dialogues with their reasons (for audit)
  manifest.json                   written by `finalize`: counts and sha256 of every shard

Counting rules (what "validated" means): a dialogue counts toward a category only if it passed every hard rule, scored at
or above the quality threshold, and was not an exact duplicate, near-duplicate or template repeat of an accepted one.
Rejected, duplicate and invalid dialogues are counted separately and never toward the target.
"""
from __future__ import annotations

import gzip
import hashlib
import json
import multiprocessing as mp
import os
import time
from collections import Counter
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any

from . import dedupe as D
from . import flows as F
from . import generator as G
from . import scoring as S
from . import validators as V

DATASET_FORMAT = 1
SHARD_SIZE = 50_000
EVAL_MOD = 50           # 1 in 50 opening template paths is reserved for evaluation (2%)
EVAL_TARGET = 10_000


@dataclass
class Config:
    version: str = "v1"
    scale: float = 1.0                 # 1.0 = 1,000,000; 0.01 = 10,000 (smoke runs and tests)
    batch: int = 5000                  # candidates per batch per category
    workers: int = max(1, (os.cpu_count() or 2) - 0)
    quality_threshold: float = 0.80
    near_distance: int = 2
    max_per_skeleton: int = 2
    max_per_opening: int = 400
    eval_target: int = EVAL_TARGET
    base_seed: int = 20261129
    stall_batches: int = 6             # stop a category after this many consecutive batches that accept < 0.5%
    categories: dict[str, int] = field(default_factory=lambda: dict(G.CATEGORIES))

    def quotas(self) -> dict[str, int]:
        return {c: max(1, round(n * self.scale)) for c, n in self.categories.items()}


def _work(args: tuple) -> list[tuple]:
    """Worker: build, validate and score candidates for a range of seeds. Returns compact tuples (no big objects)."""
    category, seeds, threshold = args
    out = []
    for seed in seeds:
        try:
            rec = G.build(category, seed)
        except F.Retry:
            out.append((seed, "retry", None, None, None, None, None))
            continue
        except Exception as e:  # a generator bug is a rejection with a visible reason, never a silent drop
            out.append((seed, "generator_error:" + type(e).__name__, None, None, None, None, None))
            continue
        reasons = V.validate(rec)
        sc = S.score(rec)
        if reasons:
            out.append((seed, "rule:" + reasons[0], reasons, sc, None, None, rec))
            continue
        if sc["quality"] < threshold:
            out.append((seed, "score_below_threshold", [], sc, None, None, rec))
            continue
        out.append((seed, "ok", [], sc, D.exact_hash(rec), D.simhash(rec), rec))
    return out


class Pipeline:
    def __init__(self, out: Path, cfg: Config):
        self.cfg = cfg
        self.root = Path(out) / cfg.version
        self.root.mkdir(parents=True, exist_ok=True)
        (self.root / "train").mkdir(exist_ok=True)
        (self.root / "eval").mkdir(exist_ok=True)
        self.state_path = self.root / "state.json"
        self.dedupe_path = self.root / "dedupe.pkl"
        self.quotas = cfg.quotas()
        self.state = self._load_state()
        self.dd = D.Deduper.load(self.dedupe_path) if self.dedupe_path.exists() else D.Deduper(cfg.near_distance, cfg.max_per_skeleton, cfg.max_per_opening)
        self._shard_fh = None
        self._eval_fh = None

    # ── state ──────────────────────────────────────────────────────────────────────────────────────────────────
    def _fresh_state(self) -> dict[str, Any]:
        return {
            "format": DATASET_FORMAT, "version": self.cfg.version, "config": asdict(self.cfg), "created_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
            "quotas": self.quotas, "eval_quota": max(1, round(self.cfg.eval_target * min(1.0, self.cfg.scale))),
            "next_seed": {c: 0 for c in self.cfg.categories}, "stalled": {c: 0 for c in self.cfg.categories}, "done": {c: False for c in self.cfg.categories},
            "generated": 0, "rejected": 0, "accepted_train": 0, "accepted_eval": 0, "shard_index": 0, "shard_count_in_current": 0,
            "by_category": {c: Counter() for c in self.cfg.categories},
            "reasons": Counter(), "eval_by_category": Counter(),
            "language_profile": Counter(), "intent": Counter(), "behaviour": Counter(), "conversation_type": Counter(), "difficulty": Counter(),
            "turn_counts": Counter(), "tools": Counter(), "score_sum": 0.0, "score_n": 0, "score_hist": Counter(),
            "assistant_skeletons": Counter(), "assistant_turns": 0, "ack_starts": Counter(),
            "batches": 0, "training_status": "not_started", "evaluation_status": "not_started", "history": [],
        }

    def _load_state(self) -> dict[str, Any]:
        if not self.state_path.exists():
            return self._fresh_state()
        s = json.loads(self.state_path.read_text("utf-8"))
        for k in ("reasons", "eval_by_category", "language_profile", "intent", "behaviour", "conversation_type", "difficulty", "turn_counts", "tools", "score_hist", "assistant_skeletons", "ack_starts"):
            s[k] = Counter(s[k])
        s["by_category"] = {c: Counter(v) for c, v in s["by_category"].items()}
        for c in self.cfg.categories:
            s["by_category"].setdefault(c, Counter())
            s["next_seed"].setdefault(c, 0)
            s["stalled"].setdefault(c, 0)
            s["done"].setdefault(c, False)
        s["quotas"] = self.quotas
        return s

    def save(self) -> None:
        s = dict(self.state)
        # keep only the most frequent assistant skeletons in the file (the report needs the head, not 100k tail entries)
        s["assistant_skeletons"] = dict(self.state["assistant_skeletons"].most_common(200))
        tmp = self.state_path.with_suffix(".tmp")
        tmp.write_text(json.dumps(s, ensure_ascii=False, indent=1, default=lambda o: dict(o) if isinstance(o, Counter) else str(o)), "utf-8")
        tmp.replace(self.state_path)
        self.dd.save(self.dedupe_path)

    # ── output ─────────────────────────────────────────────────────────────────────────────────────────────────
    def _train_fh(self):
        s = self.state
        if self._shard_fh is None or s["shard_count_in_current"] >= SHARD_SIZE:
            if self._shard_fh is not None:
                self._shard_fh.close()
                s["shard_index"] += 1
                s["shard_count_in_current"] = 0
            self._shard_fh = gzip.open(self.root / "train" / f"part-{s['shard_index']:05d}.jsonl.gz", "at", encoding="utf-8")
        return self._shard_fh

    def _write_train(self, rec: dict) -> None:
        self._train_fh().write(json.dumps(rec, ensure_ascii=False, separators=(",", ":")) + "\n")
        self.state["shard_count_in_current"] += 1

    def _write_eval(self, rec: dict) -> None:
        if self._eval_fh is None:
            self._eval_fh = gzip.open(self.root / "eval" / "eval.jsonl.gz", "at", encoding="utf-8")
        self._eval_fh.write(json.dumps(rec, ensure_ascii=False, separators=(",", ":")) + "\n")

    def _reject_sample(self, rec: dict | None, reason: str, reasons: list[str] | None) -> None:
        p = self.root / "rejected.sample.jsonl"
        n = self.state.setdefault("rejected_sample_n", 0)
        if rec is None or n >= 3000:
            return
        with open(p, "a", encoding="utf-8") as f:
            f.write(json.dumps({"reason": reason, "reasons": reasons, "turns": rec["turns"], "language_profile": rec["language_profile"], "category": rec["category"]}, ensure_ascii=False) + "\n")
        self.state["rejected_sample_n"] = n + 1

    @staticmethod
    def _public(rec: dict, cid: str, sc: dict, version: str) -> dict:
        return {
            "id": cid, "language_profile": rec["language_profile"], "category": rec["category"], "scenario": rec["scenario"],
            "conversation_type": rec["conversation_type"], "difficulty": rec["difficulty"], "turns": rec["turns"], "intent": rec["intent"],
            "behaviours": rec["behaviours"], "language_switches": rec["language_switches"], "region": rec["region"], "asr_noise": rec["asr_noise"],
            "context_requirements": rec["context_requirements"], "tool_requirements": rec["tool_requirements"],
            "quality_status": "validated", "quality": sc, "dataset_version": version, "source": "synthetic_grammar_v1",
        }

    # ── one batch for one category ─────────────────────────────────────────────────────────────────────────────
    def _accept(self, rec: dict, sc: dict, ex: int, sim: int, category: str) -> str:
        """Dedupe + split + quota. Returns the outcome label."""
        s, cfg = self.state, self.cfg
        why = self.dd.check(rec, ex, sim)
        if why:
            return why
        is_eval = int(D._h64((rec["language_profile"] + "|" + rec["_sk_first"]).encode()) % EVAL_MOD) == 0
        if is_eval:
            share = self.quotas[category] / sum(self.quotas.values())
            if s["accepted_eval"] >= s["eval_quota"] or s["eval_by_category"][category] >= max(1, round(s["eval_quota"] * share)):
                return "eval_pool_full"      # eval is stratified by category, like the training targets
            self.dd.add(rec, ex, sim)
            s["accepted_eval"] += 1
            s["eval_by_category"][category] += 1
            self._write_eval(self._public(rec, f"eval_{s['accepted_eval']:06d}", sc, cfg.version))
            return "accepted_eval"
        if s["by_category"][category]["accepted"] >= self.quotas[category]:
            return "quota_full"
        self.dd.add(rec, ex, sim)
        s["accepted_train"] += 1
        s["by_category"][category]["accepted"] += 1
        cid = f"conversation_{s['accepted_train']:07d}"
        pub = self._public(rec, cid, sc, cfg.version)
        self._write_train(pub)
        # statistics for the report (train only)
        s["language_profile"][pub["language_profile"]] += 1
        s["intent"][pub["intent"]] += 1
        s["conversation_type"][pub["conversation_type"]] += 1
        s["difficulty"][pub["difficulty"]] += 1
        s["turn_counts"][str(len(pub["turns"]))] += 1
        for b in pub["behaviours"]:
            s["behaviour"][b] += 1
        for t in pub["tool_requirements"]:
            s["tools"][t] += 1
        s["score_sum"] += sc["quality"]
        s["score_n"] += 1
        s["score_hist"][f"{int(sc['quality'] * 20) / 20:.2f}"] += 1
        for sk in rec["_sk"]:
            if sk.startswith("A:"):
                s["assistant_skeletons"][sk] += 1
                s["assistant_turns"] += 1
                first = sk.split(":", 2)[-1].split(" ")[0].lower().strip(",.।")
                if V.ACK_START.match(first):
                    s["ack_starts"][first] += 1
        return "accepted"

    def run_batch(self, pool, category: str) -> dict[str, int]:
        s, cfg = self.state, self.cfg
        n = cfg.batch
        start = s["next_seed"][category]
        s["next_seed"][category] = start + n
        cat_idx = list(cfg.categories).index(category)
        base = cfg.base_seed + cat_idx * 10_000_000_000
        seeds = [base + start + i for i in range(n)]
        chunk = max(50, n // (cfg.workers * 4))
        jobs = [(category, seeds[i:i + chunk], cfg.quality_threshold) for i in range(0, n, chunk)]
        results = [r for part in pool.imap(_work, jobs) for r in part] if pool else [r for j in jobs for r in _work(j)]
        outcome: Counter[str] = Counter()
        for seed, status, reasons, sc, ex, sim, rec in results:
            s["generated"] += 1
            if status != "ok":
                label = "generation_retry" if status == "retry" else status
                s["rejected"] += 1
                s["reasons"][label] += 1
                s["by_category"][category]["rejected"] += 1
                if reasons:
                    for r in reasons[1:]:
                        s["reasons"]["also:" + r] += 1
                self._reject_sample(rec, status, reasons)
                outcome[label] += 1
                continue
            res = self._accept(rec, sc, ex, sim, category)
            outcome[res] += 1
            if res in ("accepted", "accepted_eval", "quota_full", "eval_pool_full"):
                s["by_category"][category][res if res != "accepted" else "validated"] += 1
            else:
                s["by_category"][category][res] += 1
                s["by_category"][category]["duplicate_or_template"] += 1
                s["reasons"][res] += 1
        acc = outcome["accepted"]
        s["by_category"][category]["generated"] += n
        s["stalled"][category] = s["stalled"][category] + 1 if acc < 0.005 * n else 0
        if s["by_category"][category]["accepted"] >= self.quotas[category]:
            s["done"][category] = True
        elif s["stalled"][category] >= cfg.stall_batches:
            s["done"][category] = True
            s["by_category"][category]["stalled_short_of_quota"] = 1
        s["batches"] += 1
        return dict(outcome)

    def run(self, progress=print, max_batches: int | None = None, only: list[str] | None = None) -> None:
        s, cfg = self.state, self.cfg
        t0 = time.time()
        pool = mp.get_context("fork").Pool(cfg.workers) if cfg.workers > 1 else None
        nb = 0
        try:
            while True:
                todo = [c for c in cfg.categories if not s["done"][c] and (not only or c in only)]
                if not todo or (max_batches is not None and nb >= max_batches):
                    break
                # largest remaining quota first keeps the categories finishing together
                todo.sort(key=lambda c: self.quotas[c] - s["by_category"][c]["accepted"], reverse=True)
                c = todo[0]
                out = self.run_batch(pool, c)
                nb += 1
                if nb % 4 == 0 or max_batches:
                    self.save()
                    progress(f"[{time.time() - t0:7.0f}s] {c:<20} accepted_train={s['accepted_train']:>9,} eval={s['accepted_eval']:>6,} generated={s['generated']:>10,} rejected={s['rejected']:>9,} batch={out}")
        finally:
            if pool:
                pool.close()
                pool.join()
            for fh in (self._shard_fh, self._eval_fh):
                if fh:
                    fh.close()
            self._shard_fh = self._eval_fh = None
            self.save()

    def finalize(self) -> dict:
        files = {}
        for p in sorted((self.root / "train").glob("*.jsonl.gz")) + sorted((self.root / "eval").glob("*.jsonl.gz")):
            h = hashlib.sha256()
            n = 0
            with open(p, "rb") as f:
                for blk in iter(lambda: f.read(1 << 20), b""):
                    h.update(blk)
            with gzip.open(p, "rt", encoding="utf-8") as f:
                n = sum(1 for _ in f)
            files[str(p.relative_to(self.root))] = {"records": n, "sha256": h.hexdigest(), "bytes": p.stat().st_size}
        s = self.state
        man = {"version": self.cfg.version, "format": DATASET_FORMAT, "train_records": sum(v["records"] for k, v in files.items() if k.startswith("train")),
               "eval_records": sum(v["records"] for k, v in files.items() if k.startswith("eval")), "files": files, "target_train": sum(self.quotas.values()),
               "by_category": {c: dict(v) for c, v in s["by_category"].items()}, "quality_threshold": self.cfg.quality_threshold,
               "source": "synthetic_grammar_v1 (hand-authored templates; not human-recorded conversation)"}
        (self.root / "manifest.json").write_text(json.dumps(man, indent=1, ensure_ascii=False), "utf-8")
        return man


def iter_jsonl(path: Path):
    op = gzip.open if str(path).endswith(".gz") else open
    with op(path, "rt", encoding="utf-8") as f:
        for line in f:
            if line.strip():
                yield json.loads(line)
