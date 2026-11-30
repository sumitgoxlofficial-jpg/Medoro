"""Cloudflare Workers AI client: streaming, retry, fallback, timeout, quota, credential hygiene. No network (httpx.MockTransport)."""
import asyncio
import json

import httpx
import pytest

from app.realtime.cloudflare_ai import AuthError, CFConfig, CloudflareAI, CloudflareAIError, QuotaExceeded

SECRET = "cfut_SECRET_TOKEN_VALUE"


def sse(*chunks, usage=None):
    lines = [f"data: {json.dumps({'choices': [{'delta': {'content': c}}]})}\n\n" for c in chunks]
    if usage:
        lines.append(f"data: {json.dumps({'choices': [], 'usage': usage})}\n\n")
    return "".join(lines + ["data: [DONE]\n\n"]).encode()


def cfg(**kw):
    base = dict(account_id="acc", token=SECRET, models=["m1", "m2"], retries=1, backoff_s=0.0, first_token_s=0.3, total_s=1.0)
    base.update(kw)
    return CFConfig(**base)


def run(cf, msgs=None):
    async def go():
        return [t async for t in cf.stream(msgs or [{"role": "user", "content": "hi"}])]
    return asyncio.run(go())


def client(handler, **kw):
    return CloudflareAI(cfg(**kw), transport=httpx.MockTransport(handler))


def test_streams_chunks_and_counts_neurons_and_sends_bearer_server_side():
    seen = {}

    def h(req):
        seen["auth"], seen["url"], seen["body"] = req.headers["authorization"], str(req.url), json.loads(req.content)
        return httpx.Response(200, content=sse("Haan ", "ji.", usage={"prompt_tokens": 50, "completion_tokens": 4, "neurons": 1.5}))
    cf = client(h)
    assert run(cf) == ["Haan ", "ji."]
    assert seen["auth"] == f"Bearer {SECRET}" and seen["url"].endswith("/accounts/acc/ai/v1/chat/completions")
    assert seen["body"]["stream"] is True and seen["body"]["model"] == "m1"
    s = cf.stats()
    assert s["ok"] == 1 and s["neurons_today"] == 1.5 and s["prompt_tokens"] == 50 and s["ttft_ms"]["p50"] is not None
    assert SECRET not in json.dumps(s) and SECRET not in repr(cf.cfg)


def test_non_string_delta_does_not_crash():
    def h(req):
        return httpx.Response(200, content=b'data: {"choices":[{"delta":{"content":5}}]}\n\ndata: [DONE]\n\n')
    assert run(client(h)) == ["5"]


def test_retries_5xx_then_succeeds_on_same_model():
    calls = []

    def h(req):
        calls.append(json.loads(req.content)["model"])
        return httpx.Response(503, json={"errors": [{"message": "busy"}]}) if len(calls) == 1 else httpx.Response(200, content=sse("ok"))
    cf = client(h)
    assert run(cf) == ["ok"] and calls == ["m1", "m1"] and cf.stats()["retries"] == 1


def test_falls_back_to_next_model_after_retries_exhausted():
    calls = []

    def h(req):
        m = json.loads(req.content)["model"]
        calls.append(m)
        return httpx.Response(500, json={}) if m == "m1" else httpx.Response(200, content=sse("from m2"))
    cf = client(h)
    assert run(cf) == ["from m2"] and calls == ["m1", "m1", "m2"] and cf.stats()["fallbacks"] == 1


def test_model_not_found_skips_without_retry():
    calls = []

    def h(req):
        m = json.loads(req.content)["model"]
        calls.append(m)
        return httpx.Response(404, json={"errors": [{"message": "no such model"}]}) if m == "m1" else httpx.Response(200, content=sse("x"))
    assert run(client(h)) == ["x"] and calls == ["m1", "m2"]


def test_empty_reply_counts_as_failure_and_falls_back():
    def h(req):
        return httpx.Response(200, content=b"data: [DONE]\n\n") if json.loads(req.content)["model"] == "m1" else httpx.Response(200, content=sse("real"))
    assert run(client(h)) == ["real"]


def test_first_token_timeout_triggers_fallback():
    class Slow(httpx.AsyncByteStream):
        async def __aiter__(self):
            await asyncio.sleep(2)
            yield b""

    def h(req):
        if json.loads(req.content)["model"] == "m1":
            return httpx.Response(200, stream=Slow())
        return httpx.Response(200, content=sse("fast"))
    cf = client(h, retries=0, first_token_s=0.1)
    assert run(cf) == ["fast"] and cf.stats()["timeouts"] == 1


def test_all_models_fail_raises_without_leaking_secret():
    cf = client(lambda r: httpx.Response(500, json={}))
    with pytest.raises(CloudflareAIError) as e:
        run(cf)
    assert SECRET not in str(e.value)


def test_auth_error_is_immediate_and_not_retried():
    calls = []

    def h(req):
        calls.append(1)
        return httpx.Response(403, json={"errors": [{"message": "nope", "code": 10000}]})
    with pytest.raises(AuthError):
        run(client(h))
    assert len(calls) == 1


def test_daily_quota_429_blocks_further_calls_until_utc_reset():
    calls = []

    def h(req):
        calls.append(1)
        return httpx.Response(429, json={"errors": [{"message": "you have used up your daily free allocation of 10,000 neurons", "code": 4006}]})
    cf = client(h)
    with pytest.raises(QuotaExceeded):
        run(cf)
    with pytest.raises(QuotaExceeded):
        run(cf)
    assert len(calls) == 1 and cf.stats()["quota_blocked"] is True      # second call never left the process
    cf.st.day = "1999-01-01"                                             # a new UTC day clears the block
    cf.st.quota_blocked_until_day = "1999-01-01"
    cf.transport_swap = None
    cf.st.roll()
    assert cf.stats()["quota_blocked"] is False


def test_plain_429_is_retried_as_rate_limit_not_quota():
    n = []

    def h(req):
        n.append(1)
        return httpx.Response(429, json={"errors": [{"message": "too many requests"}]}, headers={"retry-after": "0"}) if len(n) == 1 else httpx.Response(200, content=sse("ok"))
    cf = client(h)
    assert run(cf) == ["ok"] and cf.stats()["rate_limited"] == 1


def test_error_after_words_spoken_is_not_restarted():
    class Cut(httpx.AsyncByteStream):
        async def __aiter__(self):
            yield sse("Haan ji. ").split(b"data: [DONE]")[0]
            raise httpx.ReadError("cut")

    calls = []

    def h(req):
        calls.append(1)
        return httpx.Response(200, stream=Cut())
    got = []

    async def go():
        async for t in client(h).stream([{"role": "user", "content": "x"}]):
            got.append(t)
    with pytest.raises(Exception):
        asyncio.run(go())
    assert got == ["Haan ji. "] and len(calls) == 1                      # no second answer started after the first was spoken


def test_circuit_breaker_skips_failing_model():
    calls = []

    def h(req):
        m = json.loads(req.content)["model"]
        calls.append(m)
        return httpx.Response(500, json={}) if m == "m1" else httpx.Response(200, content=sse("ok"))
    cf = client(h, retries=0, breaker_fails=2, breaker_cooldown_s=60)
    for _ in range(3):
        run(cf)
    assert calls == ["m1", "m2", "m1", "m2", "m2"]                       # third call skips m1 while its breaker is open


def test_unconfigured_raises_clear_error():
    with pytest.raises(CloudflareAIError, match="not configured"):
        run(CloudflareAI(CFConfig(account_id="", token="")))
