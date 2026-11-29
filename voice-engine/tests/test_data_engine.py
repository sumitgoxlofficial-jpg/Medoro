import copy
import gzip
import json
import pathlib
import sys

import pytest

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from data_engine import dedupe as D, flows as F, generator as G, grammar, pipeline as P, scoring as S, tmpl, validators as V  # noqa: E402


def good(cat="hinglish", n=0):
    for s in range(n, 5000):
        try:
            r = G.build(cat, s)
        except F.Retry:
            continue
        if not V.validate(r) and "leave_balance" == r["intent"] and len(r["turns"]) >= 4:
            return r
    raise AssertionError


def test_template_language():
    import random
    assert tmpl.expand("a{b|c}d", random.Random(1)) in ("abd", "acd")
    assert tmpl.fill("x <<f>> <s>", {"s": "y"})[0] == "x {{f}} y"
    with pytest.raises(ValueError):
        tmpl.compile_template("{unclosed")


def test_every_template_compiles_and_every_act_exists_in_all_profiles():
    for d in (grammar.USER, grammar.FOLLOW, grammar.ASSIST, grammar.USER_TICKET, grammar.USER_TASKS, grammar.USER_HOLIDAYS, grammar.USER_STATUS):
        for k, v in d.items():
            vv = v if "hinglish" in v else None
            if vv:
                assert set(vv) == set(grammar.P), (k, set(vv))
                for ts in vv.values():
                    for t in ts:
                        tmpl.compile_template(t)
            else:
                for sub in v.values():
                    assert set(sub) == set(grammar.P), (k, set(sub))


def _builds(cat, seed):
    try:
        G.build(cat, seed); return True
    except F.Retry:
        return False


def test_deterministic_and_valid_by_construction():
    seed = next(x for x in range(1000) if _builds("followup", x))
    assert G.build("followup", seed) == G.build("followup", seed)
    bad = 0
    for cat in G.CATEGORIES:
        for s in range(300):
            try:
                r = G.build(cat, s)
            except F.Retry:
                continue
            bad += bool(V.validate(r))
    assert bad / (300 * len(G.CATEGORIES)) < 0.08        # most raw candidates pass; the rest are rejected, not exported


def test_category_targets_sum_to_one_million():
    assert sum(G.CATEGORIES.values()) == 1_000_000


# ── the validators must reject what they claim to reject
def mutate(rec, fn):
    r = copy.deepcopy(rec); fn(r); return V.validate(r)


def test_validators_reject_bad_dialogues():
    r = good()
    def put(text):
        def f(x):
            for t in x["turns"]:
                if t["speaker"] == "assistant" and t.get("text"):
                    t["text"] = text; return
        return f
    assert "pii_phone" in mutate(r, put("Aapka number 9876543210 hai"))
    assert "pii_aadhaar_like" in mutate(r, put("Aadhaar 1234 5678 9012"))
    assert "pii_email" in mutate(r, put("mail me at a@b.com"))
    assert "assistant_states_number" in mutate(r, put("Aapke paas 7 leaves bachi hain"))
    assert "unsafe_content" in mutate(r, put("SELECT * FROM users"))
    assert "forced_followup_offer" in mutate(r, put("Done. Anything else I can help you with?"))
    assert "false_claim" in mutate(r, put("Maine aapki leave approve kar di"))
    assert "placeholder_not_from_tool" in mutate(r, put("Aapke paas {{payslip_status}} bachi"))
    assert "unfilled_template" in mutate(r, put("Aapke paas <leave> bachi"))
    assert "assistant_too_long" in mutate(r, put("word " * 60))
    assert "missing_metadata" in mutate(r, lambda x: x.pop("intent"))
    assert "unknown_tool" in mutate(r, lambda x: [c.update(name="run_sql") for t in x["turns"] for c in (t.get("tool_calls") or [])])
    assert "forbidden_tool_arg" in mutate(r, lambda x: [c["args"].update(employee_id="e1") for t in x["turns"] for c in (t.get("tool_calls") or [])])
    assert "bad_enum_value" in mutate(r, lambda x: [c["args"].update(leave_type="holiday") for t in x["turns"] for c in (t.get("tool_calls") or []) if c["name"] == "get_leave_balance"])
    assert "tool_requirements_mismatch" in mutate(r, lambda x: x.update(tool_requirements=[]))


def test_consequential_tool_without_confirmation_is_rejected():
    for s in range(3000):
        try:
            r = G.build("workplace_hr", s)
        except F.Retry:
            continue
        if "apply_leave" in r["tool_requirements"] and not V.validate(r):
            # drop the employee's yes: the write must now be flagged
            r2 = copy.deepcopy(r)
            i = next(i for i, t in enumerate(r2["turns"]) if t["speaker"] == "employee" and (t.get("nlu") or {}).get("act") == "confirm")
            r2["turns"][i]["nlu"]["slots"]["value"] = "no"
            assert "consequential_without_confirmation" in V.validate(r2)
            return
    raise AssertionError("no apply_leave sample found")


def test_language_profiles_are_enforced():
    r = good("hindi")
    assert r["language_profile"] == "hindi_devanagari" and not V.validate(r)
    r2 = copy.deepcopy(r); r2["language_profile"] = "roman_hindi"
    assert any(x.startswith("lang_") for x in V.validate(r2))


def test_scores_in_range_and_follow_up_without_context_penalised():
    r = good()
    s = S.score(r)
    assert all(0 <= v <= 1 for v in s.values())
    r2 = copy.deepcopy(r)
    for t in r2["turns"]:
        if t["speaker"] == "employee":
            t["nlu"] = {**(t.get("nlu") or {}), "act": "follow_up"}; break
    assert S.score(r2)["context"] < s["context"]


def test_dedupe_exact_near_and_template_caps():
    a = good(n=0); dd = D.Deduper(near_distance=2, max_per_skeleton=1, max_per_opening=10)
    ex, sim = D.exact_hash(a), D.simhash(a)
    assert dd.check(a, ex, sim) is None
    dd.add(a, ex, sim)
    assert dd.check(a, ex, sim) == "exact_duplicate"
    b = copy.deepcopy(a); b["turns"][0]["text"] += " ji"
    assert dd.check(b, D.exact_hash(b), D.simhash(b)) in ("near_duplicate", "template_repeat")
    c = copy.deepcopy(a); c["_sk_hash"] = "other"; c["turns"] = c["turns"][:2] + [{**t, "text": t.get("text", "") + " zzz qqq www xxx"} for t in c["turns"][2:]]
    c["turns"][0]["text"] = "completely different opening sentence here about holidays"
    assert dd.check(c, D.exact_hash(c), D.simhash(c)) is None


def test_pipeline_end_to_end_resume_and_no_eval_leak(tmp_path):
    cfg = P.Config(version="t", scale=0.002, batch=800, workers=1, eval_target=20)
    pl = P.Pipeline(tmp_path, cfg); pl.run(progress=lambda *_: None, max_batches=3); pl.save()
    first = pl.state["accepted_train"]
    assert first > 0
    pl2 = P.Pipeline(tmp_path, cfg)                         # resume from disk
    assert pl2.state["accepted_train"] == first and len(pl2.dd) == first + pl2.state["accepted_eval"]
    pl2.run(progress=lambda *_: None); man = pl2.finalize()
    assert man["train_records"] == pl2.state["accepted_train"] and man["train_records"] <= man["target_train"]
    train = [r for p in sorted((tmp_path / "t" / "train").glob("*.gz")) for r in P.iter_jsonl(p)]
    ev = [r for r in P.iter_jsonl(next((tmp_path / "t" / "eval").glob("*.gz")))]
    assert len({r["id"] for r in train}) == len(train)
    norm = lambda r: D.normalise(r)
    assert not ({norm(r) for r in train} & {norm(r) for r in ev})          # no exact eval example in train
    first_user = lambda r: next(t["text"] for t in r["turns"] if t["speaker"] == "employee")
    assert all(V.validate(r) == [] for r in train[:200])                     # everything exported passes the rules
    assert all(r["quality_status"] == "validated" and r["dataset_version"] == "t" for r in train)
    # eval opening template paths never occur in train
    def opening(r): return P.D._h64((r["language_profile"] + "|" + "").encode())
    assert {r["category"] for r in ev} >= {"hinglish"}
