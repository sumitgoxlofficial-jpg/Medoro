"""Short-lived signed session tickets.

The HRMS (Next.js) signs a ticket for the *signed-in* employee after checking their session; the browser presents it as
the first WebSocket message. The AI service only ever learns an opaque subject and a first name: no employee id, no
credentials, no HRMS data. Key = HMAC(MEDORO_AI_TOKEN, "medoro-voice-ticket-v1"), so the same shared secret the app
and the AI host already hold is used, and it never travels.

    ticket = base64url(json payload) + "." + base64url(HMAC-SHA256(key, base64url(json payload)))
    payload = {"sub": <opaque>, "name": <first name>, "lang": "hinglish|hindi|english|auto", "exp": <unix s>, "nonce": <random>}

A ticket is single use (nonce remembered until it expires).
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import time


class TicketError(Exception):
    pass


def _b64(b: bytes) -> str:
    return base64.urlsafe_b64encode(b).rstrip(b"=").decode()


def _unb64(s: str) -> bytes:
    return base64.urlsafe_b64decode(s + "=" * (-len(s) % 4))


def derive_key(token: str) -> bytes:
    if len(token) < 24:
        raise TicketError("service token too short")
    return hmac.new(token.encode(), b"medoro-voice-ticket-v1", hashlib.sha256).digest()


def sign(key: bytes, payload: dict) -> str:
    body = _b64(json.dumps(payload, separators=(",", ":"), ensure_ascii=False).encode())
    return body + "." + _b64(hmac.new(key, body.encode(), hashlib.sha256).digest())


class Verifier:
    def __init__(self, token: str, ttl_s: int = 90):
        self.key = derive_key(token)
        self.ttl = ttl_s
        self._seen: dict[str, float] = {}

    def verify(self, ticket: str, now: float | None = None) -> dict:
        now = time.time() if now is None else now
        try:
            body, mac = ticket.split(".", 1)
        except ValueError as e:
            raise TicketError("malformed") from e
        want = _b64(hmac.new(self.key, body.encode(), hashlib.sha256).digest())
        if not hmac.compare_digest(want, mac):
            raise TicketError("bad signature")
        try:
            p = json.loads(_unb64(body))
        except Exception as e:  # noqa: BLE001
            raise TicketError("malformed") from e
        exp = p.get("exp")
        if not isinstance(exp, (int, float)) or exp < now:
            raise TicketError("expired")
        if exp > now + self.ttl + 5:
            raise TicketError("lifetime too long")
        nonce = str(p.get("nonce", ""))
        if len(nonce) < 8:
            raise TicketError("no nonce")
        self._seen = {n: e for n, e in self._seen.items() if e >= now}
        if nonce in self._seen:
            raise TicketError("replayed")
        self._seen[nonce] = exp
        if not p.get("sub"):
            raise TicketError("no subject")
        return p
