"""Security middleware: request IDs, security headers, per-client rate limits.

One pass over each request:
  1. attach/propagate an x-request-id (echoes a client-supplied valid id)
  2. rate-limit writes and reads per client (sliding window, in-memory)
  3. stamp security headers on every response (including 429s)

Design notes:
  * By default the limiter is in-memory and per-process: this is a demo-scale
    monolith. SEC-005: set `MEDISAATHI_RATE_STORE=sqlite` (plus
    `MEDISAATHI_RATE_KEY_SECRET`, optional `MEDISAATHI_RATE_DB_PATH`) to make
    every worker process on the same host / database file draw from ONE
     budget. `app/rate_store.py` documents exactly what that does and does not
     cover (the web tier has the same opt-in SQLite store since 2026-12-28;
     its default remains in-process; cross-host needs a network store).
    The `RateLimiter` interface (allow(key) -> bool) is the swap point
    (see docs/DECISIONS.md ADR-006).
  * Request IDs are server-generated UUIDs; client-supplied ids are accepted
    only if they match a sane id pattern, so they can never smuggle header
    content into logs or responses (CRLF/unicode abuse).
  * Client key = socket address. X-Forwarded-For is honored ONLY when
    MEDISAATHI_TRUST_PROXY=1. Red-team finding: an unconditionally-trusted XFF
    lets an attacker rotate the header to mint a fresh bucket per request
    (limit bypass) AND spray junk keys to evict real clients. Behind a proxy
    that overwrites XFF, set the env flag; never trust client-supplied hops.
  * We do not log or persist the client key.
"""
from __future__ import annotations

import os
import re
import uuid

from fastapi import Request, Response
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint

from .rate_store import SlidingWindowLimiter as SlidingWindowLimiter  # re-export for callers/tests
from .rate_store import build_limiter

_REQUEST_ID_RE = re.compile(r"^[A-Za-z0-9_-]{8,64}$")

# Write endpoints (mutations) get a tighter bucket than reads. Env-overridable
# so deployments (and load benchmarks) can tune without code changes.
_WRITE_METHODS = {"POST", "PUT", "PATCH", "DELETE"}
WRITE_LIMIT = int(os.environ.get("MEDISAATHI_RATE_WRITE", "60"))   # requests
WRITE_WINDOW_S = int(os.environ.get("MEDISAATHI_RATE_WRITE_WINDOW", "60"))
READ_LIMIT = int(os.environ.get("MEDISAATHI_RATE_READ", "300"))
READ_WINDOW_S = int(os.environ.get("MEDISAATHI_RATE_READ_WINDOW", "60"))
# Set ONLY behind a proxy that overwrites X-Forwarded-For (nginx, ALB, ...).
TRUST_PROXY = os.environ.get("MEDISAATHI_TRUST_PROXY", "0") == "1"

_SECURITY_HEADERS = {
    "x-content-type-options": "nosniff",
    "x-frame-options": "DENY",
    "referrer-policy": "no-referrer",
    "content-security-policy": "default-src 'none'; frame-ancestors 'none'",
}


# Process-wide limiters (created before the app starts serving). With
# MEDISAATHI_RATE_STORE=sqlite both instances are backed by a shared SQLite
# table; otherwise they are the original per-process sliding windows. Separate
# namespaces keep a client's read budget distinct from its write budget.
_WRITES = build_limiter("write", WRITE_LIMIT, WRITE_WINDOW_S)
_READS = build_limiter("read", READ_LIMIT, READ_WINDOW_S)


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    """Request id + security headers + rate limit in a single middleware.

    Limiters live at module level (one process-wide bucket each) and limits
    are re-read from the module constants on every request, so policy changes
    take effect without rebuilding the app.
    """

    async def dispatch(
        self, request: Request, call_next: RequestResponseEndpoint
    ) -> Response:
        request_id = self._request_id(request)

        _WRITES.limit, _WRITES.window = WRITE_LIMIT, WRITE_WINDOW_S
        _READS.limit, _READS.window = READ_LIMIT, READ_WINDOW_S
        limiter = _WRITES if request.method in _WRITE_METHODS else _READS
        if not limiter.allow(self._client_key(request)):
            resp = JSONResponse(
                status_code=429,
                content={"ok": False, "data": None,
                         "error": "rate limit exceeded; slow down and retry",
                         "meta": {"retry_after_s": WRITE_WINDOW_S}},
            )
            self._stamp(resp, request_id)
            return resp

        request.state.request_id = request_id
        response = await call_next(request)
        self._stamp(response, request_id)
        return response

    @staticmethod
    def _request_id(request: Request) -> str:
        supplied = request.headers.get("x-request-id", "")
        if _REQUEST_ID_RE.fullmatch(supplied):
            return supplied
        return uuid.uuid4().hex

    @staticmethod
    def _client_key(request: Request) -> str:
        # Trust the proxy chain only when explicitly declared. A client-supplied
        # X-Forwarded-For is a credential claim, not a fact (see module docstring).
        if TRUST_PROXY:
            fwd = request.headers.get("x-forwarded-for", "")
            first_hop = fwd.split(",")[0].strip() if fwd else ""
            if first_hop:
                return first_hop
        return request.client.host if request.client else "unknown"

    @staticmethod
    def _stamp(response: Response, request_id: str) -> None:
        response.headers["x-request-id"] = request_id
        for k, v in _SECURITY_HEADERS.items():
            response.headers.setdefault(k, v)
