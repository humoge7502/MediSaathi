"""Service authentication for the FastAPI tier.

The API tier is a loopback-only verification service, not a multi-user product
surface. It still holds prescription states in its SQLite store, so every route
except liveness/readiness must require a bearer credential rather than relying
on the compose port binding alone.

The credential is one deployment-wide API key from ``MEDISAATHI_API_KEY``
(minimum 32 characters). It is compared in constant time and never logged.
This is service authentication, not per-user identity or authorisation, and it
does not add TLS termination. See docs/SECURITY_ARCHITECTURE.md.

``MEDISAATHI_API_AUTH_DEV_OPEN=1`` is the explicit local/test escape used by
the test harness and local tools. It must not be set in a deployment.
"""
from __future__ import annotations

import hmac
import os

from fastapi import Request, Response
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint

API_KEY_ENV = "MEDISAATHI_API_KEY"
AUTH_DEV_OPEN_ENV = "MEDISAATHI_API_AUTH_DEV_OPEN"
MIN_API_KEY_LENGTH = 32
PUBLIC_PATHS = frozenset({"/healthz", "/readyz"})


def _bearer_token(header: str | None) -> str | None:
    if not header:
        return None
    parts = header.strip().split(None, 1)
    if len(parts) != 2 or parts[0].lower() != "bearer":
        return None
    token = parts[1].strip()
    return token or None


class ApiAuthMiddleware(BaseHTTPMiddleware):
    """Require the configured bearer key on every non-public API route."""

    async def dispatch(
        self, request: Request, call_next: RequestResponseEndpoint
    ) -> Response:
        # CORS preflight is not an authorised API call; it only discovers policy.
        if request.method == "OPTIONS" or request.url.path in PUBLIC_PATHS:
            return await call_next(request)

        if os.environ.get(AUTH_DEV_OPEN_ENV) == "1":
            return await call_next(request)

        expected = os.environ.get(API_KEY_ENV, "")
        if len(expected) < MIN_API_KEY_LENGTH:
            return JSONResponse(
                status_code=503,
                content={
                    "ok": False,
                    "data": None,
                    "error": "API authentication is not configured",
                    "meta": None,
                },
            )

        provided = _bearer_token(request.headers.get("authorization"))
        if provided is None or not hmac.compare_digest(
            provided.encode("utf-8"), expected.encode("utf-8")
        ):
            response = JSONResponse(
                status_code=401,
                content={
                    "ok": False,
                    "data": None,
                    "error": "authentication required",
                    "meta": {"scheme": "Bearer"},
                },
            )
            response.headers["www-authenticate"] = "Bearer"
            return response

        return await call_next(request)
