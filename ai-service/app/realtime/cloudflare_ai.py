"""Cloudflare Workers AI client for the live-call brain (RT_BRAIN=cloudflare).

Server-side only: CLOUDFLARE_ACCOUNT_ID / CLOUDFLARE_API_TOKEN are read from the environment of this process (never sent to the
browser, never logged, never in an error message). It speaks the OpenAI-compatible endpoint
  POST https://api.cloudflare.com/client/v4/accounts/{id}/ai/v1/chat/completions   (stream=true -> SSE)

Reliability rules (a caller on the phone cannot wait):
  * first-token timeout and an overall deadline per attempt
  * retry only BEFORE the first token was produced (429 / 5xx / timeout / network), with jittered backoff, honouring Retry-After
  * fallback chain of models (CF_AI_MODELS); a model that fails repeatedly is skipped for a cool-down (circuit breaker)
  * once words were yielded, a failure is NOT retried (the caller already spoke them); it propagates, LocalLLM stops there
  * quota: Cloudflare's free allocation is 10,000 neurons/day, reset 00:00 UTC. The response's usage.neurons is summed per UTC day;
    a 429 quota error stops all calls until the reset so the call falls straight back to the rule replies (no wasted seconds)
"""
from __future__ import annotations

import asyncio
import json
import logging
import os
import random
import time
from collections import deque
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import AsyncIterator

import httpx

log = logging.getLogger("medoro.cf_ai")

API = "https://api.cloudflare.com/client/v4"
# Measured 2026-11-30 from a cloud container (docs/ai-hr-assistant/CLOUDFLARE_WORKERS_AI.md): 8b-fast TTFT p50 ~660 ms, ~7 neurons/reply.
# The 70b is the quality fallback (~2 s total, ~48 neurons). Reasoning models (gemma-4, glm-4.7-flash) returned empty `content`: not used.
DEFAULT_MODELS = ["@cf/meta/llama-3.1-8b-instruct-fast", "@cf/meta/llama-3.3-70b-instruct-fp8-fast"]


class CloudflareAIError(Exception):
    """Never carries the token or the request body."""


class QuotaExceeded(CloudflareAIError):
    pass


class AuthError(CloudflareAIError):
    pass


def _f(name: str, default: float) -> float:
    try:
        return float(os.environ.get(name, default))
    except ValueError:
        return default


@dataclass
class CFConfig:
    account_id: str = field(default_factory=lambda: os.environ.get("CLOUDFLARE_ACCOUNT_ID", "").strip())
    token: str = field(default_factory=lambda: os.environ.get("CLOUDFLARE_API_TOKEN", "").strip(), repr=False)
    models: list[str] = field(default_factory=lambda: [m.strip() for m in os.environ.get("CF_AI_MODELS", "").split(",") if m.strip()] or list(DEFAULT_MODELS))
    first_token_s: float = field(default_factory=lambda: _f("CF_AI_FIRST_TOKEN_TIMEOUT_S", 4))
    total_s: float = field(default_factory=lambda: _f("CF_AI_TOTAL_TIMEOUT_S", 15))
    retries: int = field(default_factory=lambda: int(_f("CF_AI_RETRIES", 1)))            # extra attempts per model
    backoff_s: float = field(default_factory=lambda: _f("CF_AI_BACKOFF_S", 0.25))
    max_tokens: int = field(default_factory=lambda: int(_f("CF_AI_MAX_TOKENS", 160)))
    temperature: float = field(default_factory=lambda: _f("CF_AI_TEMPERATURE", 0.3))
    breaker_fails: int = field(default_factory=lambda: int(_f("CF_AI_BREAKER_FAILS", 3)))
    breaker_cooldown_s: float = field(default_factory=lambda: _f("CF_AI_BREAKER_COOLDOWN_S", 60))
    daily_neuron_budget: float = field(default_factory=lambda: _f("CF_AI_DAILY_NEURON_BUDGET", 10000))  # free allocation; raise on a paid plan
    warn_fraction: float = 0.8

    @property
    def configured(self) -> bool:
        return bool(self.account_id and self.token)


def _utc_day() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d")


class Stats:
    """In-memory counters (per process). Exposed by CloudflareAI.stats() for /health; nothing sensitive in here."""

    def __init__(self) -> None:
        self.day = _utc_day()
        self.requests = self.ok = self.failures = self.retries = self.fallbacks = self.rate_limited = self.timeouts = 0
        self.neurons = 0.0
        self.prompt_tokens = self.completion_tokens = 0
        self.ttft_ms: deque[float] = deque(maxlen=200)
        self.total_ms: deque[float] = deque(maxlen=200)
        self.by_model: dict[str, int] = {}
        self.quota_blocked_until_day: str | None = None
        self.warned = False

    def roll(self) -> None:
        if self.day != _utc_day():
            fresh = Stats()
            fresh.ttft_ms, fresh.total_ms = self.ttft_ms, self.total_ms
            self.__dict__.update(fresh.__dict__)

    def snapshot(self, budget: float) -> dict:
        def pct(xs, p):
            s = sorted(xs)
            return round(s[min(len(s) - 1, int(len(s) * p))]) if s else None
        return {"utc_day": self.day, "requests": self.requests, "ok": self.ok, "failures": self.failures, "retries": self.retries,
                "fallbacks": self.fallbacks, "rate_limited": self.rate_limited, "timeouts": self.timeouts,
                "neurons_today": round(self.neurons, 2), "neuron_budget": budget, "neurons_used_pct": round(100 * self.neurons / budget, 1) if budget else None,
                "prompt_tokens": self.prompt_tokens, "completion_tokens": self.completion_tokens,
                "ttft_ms": {"p50": pct(self.ttft_ms, 0.5), "p95": pct(self.ttft_ms, 0.95)}, "total_ms": {"p50": pct(self.total_ms, 0.5), "p95": pct(self.total_ms, 0.95)},
                "by_model": dict(self.by_model), "quota_blocked": self.quota_blocked_until_day == self.day}


class CloudflareAI:
    def __init__(self, cfg: CFConfig | None = None, transport: httpx.AsyncBaseTransport | None = None):
        self.cfg = cfg or CFConfig()
        self._transport = transport
        self.st = Stats()
        self._fails: dict[str, int] = {}
        self._open_until: dict[str, float] = {}

    # ---- public ----
    def stats(self) -> dict:
        self.st.roll()
        return {"configured": self.cfg.configured, "models": self.cfg.models, **self.st.snapshot(self.cfg.daily_neuron_budget)}

    async def stream(self, messages: list[dict]) -> AsyncIterator[str]:
        """Yields text chunks. Raises CloudflareAIError (or a subclass) only if every model failed before producing a word."""
        if not self.cfg.configured:
            raise CloudflareAIError("Cloudflare AI is not configured (CLOUDFLARE_ACCOUNT_ID / CLOUDFLARE_API_TOKEN)")
        self.st.roll()
        if self.st.quota_blocked_until_day == self.st.day:
            raise QuotaExceeded("Cloudflare daily free allocation used up; resumes at 00:00 UTC")
        last: Exception | None = None
        tried = 0
        for model in self.cfg.models:
            if self._open_until.get(model, 0) > time.monotonic():
                continue                                                # circuit open: skip this model for now
            if tried:
                self.st.fallbacks += 1
            tried += 1
            for attempt in range(self.cfg.retries + 1):
                produced = False
                try:
                    async for piece in self._one(model, messages):
                        produced = True
                        yield piece
                    self._fails[model] = 0
                    return
                except (QuotaExceeded, AuthError):
                    raise
                except asyncio.CancelledError:
                    raise
                except Exception as e:  # noqa: BLE001
                    if produced:
                        raise                                           # words already spoken: never restart the answer
                    last = e
                    self.st.failures += 1
                    retryable = getattr(e, "retryable", True)
                    log.warning("cf_ai model=%s attempt=%d failed: %s", model, attempt + 1, e)
                    if not retryable:
                        break                                           # e.g. model not found: next model
                    if attempt < self.cfg.retries:
                        self.st.retries += 1
                        await asyncio.sleep(getattr(e, "retry_after", None) or self.cfg.backoff_s * (2 ** attempt) * (0.5 + random.random()))
            self._fails[model] = self._fails.get(model, 0) + 1
            if self._fails[model] >= self.cfg.breaker_fails:
                self._open_until[model] = time.monotonic() + self.cfg.breaker_cooldown_s
                self._fails[model] = 0
        raise CloudflareAIError(f"all Cloudflare models failed: {last}" if last else "all Cloudflare models are cooling down")

    # ---- one attempt ----
    async def _one(self, model: str, messages: list[dict]) -> AsyncIterator[str]:
        c = self.cfg
        url = f"{API}/accounts/{c.account_id}/ai/v1/chat/completions"
        body = {"model": model, "messages": messages, "stream": True, "max_tokens": c.max_tokens, "temperature": c.temperature}
        headers = {"Authorization": f"Bearer {c.token}", "Content-Type": "application/json"}
        self.st.requests += 1
        t0 = time.perf_counter()
        first = True
        try:
            async with httpx.AsyncClient(transport=self._transport, timeout=httpx.Timeout(c.total_s, connect=3)) as client:
                async with client.stream("POST", url, json=body, headers=headers) as r:
                    if r.status_code != 200:
                        raise await self._http_error(r)
                    lines = r.aiter_lines()
                    while True:
                        try:
                            line = await asyncio.wait_for(lines.__anext__(), c.first_token_s if first else c.total_s)
                        except StopAsyncIteration:
                            break
                        except (asyncio.TimeoutError, httpx.TimeoutException) as e:
                            self.st.timeouts += 1
                            raise _Retryable(f"timeout after {'first-token' if first else 'idle'} wait") from e
                        if time.perf_counter() - t0 > c.total_s:
                            raise _Retryable("overall deadline exceeded")
                        if not line.startswith("data:"):
                            continue
                        data = line[5:].strip()
                        if data == "[DONE]":
                            break
                        try:
                            j = json.loads(data)
                        except ValueError:
                            continue
                        if j.get("usage"):
                            self._count_usage(j["usage"])
                        ch = (j.get("choices") or [{}])[0]
                        text = (ch.get("delta") or {}).get("content")
                        if text is not None and not isinstance(text, str):
                            text = str(text)                            # some models emit numbers as a bare JSON value
                        if text:
                            if first:
                                self.st.ttft_ms.append((time.perf_counter() - t0) * 1000)
                                first = False
                            yield text
        except httpx.TimeoutException as e:
            self.st.timeouts += 1
            raise _Retryable("timeout") from e
        except httpx.TransportError as e:
            raise _Retryable(f"network error {type(e).__name__}") from e
        if first:
            raise _Retryable("empty reply")
        self.st.ok += 1
        self.st.by_model[model] = self.st.by_model.get(model, 0) + 1
        self.st.total_ms.append((time.perf_counter() - t0) * 1000)

    async def _http_error(self, r: httpx.Response) -> Exception:
        await r.aread()
        msg, code = "", None
        try:
            j = r.json()
            errs = j.get("errors") or ([j["error"]] if isinstance(j.get("error"), dict) else [])
            if errs:
                msg, code = str(errs[0].get("message", ""))[:200], errs[0].get("code")
        except Exception:  # noqa: BLE001
            pass
        s = r.status_code
        if s in (401, 403):
            return AuthError(f"Cloudflare rejected the credentials ({s}); check token permission 'Workers AI: Read/Edit' and the account id")
        if s == 429:
            self.st.rate_limited += 1
            if code == 4006 or "daily free allocation" in msg.lower() or "neurons" in msg.lower():
                self.st.quota_blocked_until_day = self.st.day
                return QuotaExceeded(f"Cloudflare daily allocation exhausted ({msg})")
            e = _Retryable(f"rate limited (429) {msg}")
            try:
                e.retry_after = min(2.0, float(r.headers.get("retry-after", "")))
            except ValueError:
                pass
            return e
        if s >= 500:
            return _Retryable(f"Cloudflare {s} {msg}")
        err = CloudflareAIError(f"Cloudflare {s}: {msg}")           # 400/404: bad request or model gone -> next model, no retry
        err.retryable = False  # type: ignore[attr-defined]
        return err

    def _count_usage(self, u: dict) -> None:
        self.st.prompt_tokens += int(u.get("prompt_tokens") or 0)
        self.st.completion_tokens += int(u.get("completion_tokens") or 0)
        self.st.neurons += float(u.get("neurons") or 0)
        if not self.st.warned and self.cfg.daily_neuron_budget and self.st.neurons >= self.cfg.warn_fraction * self.cfg.daily_neuron_budget:
            self.st.warned = True
            log.warning("cf_ai quota: %.0f of %.0f neurons used today (UTC)", self.st.neurons, self.cfg.daily_neuron_budget)


class _Retryable(CloudflareAIError):
    retryable = True
    retry_after: float | None = None
