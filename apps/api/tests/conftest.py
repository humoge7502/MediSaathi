"""Shared test isolation for the API tier.

WHY THIS FILE EXISTS
--------------------
The request rate limiter (`app.middleware_security._WRITES` / `_READS`) is a
**process-global** object: one bucket per client key, created once at module
import and never reset. That is correct for a single-serving process and wrong
for a test process that hosts hundreds of requests in one minute.

Measured, not guessed: a full `pytest apps/api` run makes enough POSTs from the
same TestClient key to trip the 60-writes-per-60s bucket. The 429 response body
is `{"ok": false, "data": null, ...}`, so a test that subscripts
`r.json()["data"]["prescription_id"]` gets `TypeError: 'NoneType' object is not
subscriptable` — an intermittent failure that depends only on how fast the suite
ran, not on any code change. It was observed once at
`tests/test_state_roundtrip.py::test_the_demo_case_explanation_route_answers_in_tamil`
and passed on a rerun.

The fix is isolation, not a larger limit: each test starts with empty buckets, so
one test's traffic cannot spend another test's budget. Tests that deliberately
exercise the limiter (see `test_redteam.py`) replace the attributes with
`monkeypatch.setattr`, which restores them afterwards on its own; this fixture
therefore snapshots and restores rather than permanently replacing.

The buckets are re-instantiated per test rather than cleared, because the class
exposes no clear() and a fresh object is the smallest thing that cannot leak.
"""
from __future__ import annotations

import os

import pytest

# The API tier requires a service bearer key by default. Unit tests exercise the
# handlers, not the deployment credential; test_api_auth.py explicitly removes
# this escape and tests the real gate. Local tools opt in for the same reason.
os.environ.setdefault("MEDISAATHI_API_AUTH_DEV_OPEN", "1")


@pytest.fixture(autouse=True)
def _reset_rate_limiters():
    """Start every test with empty rate-limit buckets; restore afterwards.

    Autouse because the leak is invisible in any single test file — it only
    shows up under whole-suite ordering, which is exactly the kind of flake
    nobody would think to protect against by hand.
    """
    from app import middleware_security as ms

    original_writes, original_reads = ms._WRITES, ms._READS
    ms._WRITES = ms.SlidingWindowLimiter(ms.WRITE_LIMIT, ms.WRITE_WINDOW_S)
    ms._READS = ms.SlidingWindowLimiter(ms.READ_LIMIT, ms.READ_WINDOW_S)
    try:
        yield
    finally:
        ms._WRITES, ms._READS = original_writes, original_reads
