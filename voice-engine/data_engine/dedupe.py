"""Exact, near-duplicate and template-repetition control, with resumable state.

exact      blake2b of the normalised dialogue text.
near       64-bit SimHash over word 3-grams of the whole dialogue; a candidate is a near-duplicate when its Hamming
           distance to any accepted dialogue is <= `near_distance` (default 2). Found with 3 bands (22/21/21 bits):
           by the pigeonhole principle two hashes within distance 2 agree on at least one band.
template   `_sk_hash`: the dialogue's *template path* (the expanded wording of every turn before slot values and style
           noise are applied). At most `max_per_skeleton` accepted dialogues may share a path, and at most
           `max_per_opening` may share the same opening employee template. This is what stops "the same conversation
           with a different date" from being counted a thousand times.

A dialogue is checked against ACCEPTED dialogues only; rejected ones never block later ones.
"""
from __future__ import annotations

import hashlib
import pickle
import re
from array import array
from collections import Counter
from pathlib import Path

_NORM = re.compile(r"[^\wऀ-ॿ]+")


def normalise(rec: dict) -> str:
    text = " ".join(t.get("text", "") for t in rec["turns"] if t["speaker"] != "tool")
    return _NORM.sub(" ", text.lower()).strip()


def _h64(b: bytes) -> int:
    return int.from_bytes(hashlib.blake2b(b, digest_size=8).digest(), "big")


def exact_hash(rec: dict) -> int:
    return _h64(normalise(rec).encode())


def simhash(rec: dict) -> int:
    toks = normalise(rec).split()
    shingles = [" ".join(toks[i:i + 3]) for i in range(max(1, len(toks) - 2))]
    v = [0] * 64
    for s in shingles:
        h = _h64(s.encode())
        for b in range(64):
            v[b] += 1 if (h >> b) & 1 else -1
    out = 0
    for b in range(64):
        if v[b] > 0:
            out |= 1 << b
    return out


_BANDS = ((0, 22), (22, 21), (43, 21))


def _band(h: int, i: int) -> int:
    lo, n = _BANDS[i]
    return (h >> lo) & ((1 << n) - 1)


class Deduper:
    def __init__(self, near_distance: int = 2, max_per_skeleton: int = 2, max_per_opening: int = 400):
        self.near_distance = near_distance
        self.max_per_skeleton = max_per_skeleton
        self.max_per_opening = max_per_opening
        self.exact: set[int] = set()
        self.hashes = array("Q")
        self.heads: list[dict[int, int]] = [dict(), dict(), dict()]
        self.nxt: list[array] = [array("i"), array("i"), array("i")]
        self.skeletons: Counter[str] = Counter()
        self.openings: Counter[str] = Counter()

    def __len__(self) -> int:
        return len(self.hashes)

    def check(self, rec: dict, exact: int, sim: int) -> str | None:
        """Returns the reason this dialogue is a duplicate, or None. Does not record anything."""
        if exact in self.exact:
            return "exact_duplicate"
        for i in range(3):
            j = self.heads[i].get(_band(sim, i), -1)
            while j >= 0:
                if bin(self.hashes[j] ^ sim).count("1") <= self.near_distance:
                    return "near_duplicate"
                j = self.nxt[i][j]
        if self.skeletons[rec["_sk_hash"]] >= self.max_per_skeleton:
            return "template_repeat"
        key = rec["language_profile"] + "|" + rec["_sk_first"]
        if self.openings[key] >= self.max_per_opening:
            return "opening_template_saturated"
        return None

    def add(self, rec: dict, exact: int, sim: int) -> None:
        self.exact.add(exact)
        idx = len(self.hashes)
        self.hashes.append(sim)
        for i in range(3):
            b = _band(sim, i)
            self.nxt[i].append(self.heads[i].get(b, -1))
            self.heads[i][b] = idx
        self.skeletons[rec["_sk_hash"]] += 1
        self.openings[rec["language_profile"] + "|" + rec["_sk_first"]] += 1

    def save(self, path: Path) -> None:
        tmp = path.with_suffix(".tmp")
        with open(tmp, "wb") as f:
            pickle.dump({"d": (self.near_distance, self.max_per_skeleton, self.max_per_opening), "exact": self.exact, "hashes": self.hashes,
                         "heads": self.heads, "nxt": self.nxt, "skeletons": self.skeletons, "openings": self.openings}, f, protocol=pickle.HIGHEST_PROTOCOL)
        tmp.replace(path)

    @classmethod
    def load(cls, path: Path) -> "Deduper":
        with open(path, "rb") as f:
            s = pickle.load(f)
        d = cls(*s["d"])
        d.exact, d.hashes, d.heads, d.nxt, d.skeletons, d.openings = s["exact"], s["hashes"], s["heads"], s["nxt"], s["skeletons"], s["openings"]
        return d
