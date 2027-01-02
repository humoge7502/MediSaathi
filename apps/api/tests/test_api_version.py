"""API version contract (P5-25, docs/API_VERSIONING.md).

Every API-tier response — health, error, 404 — carries
`x-medisaathi-api-version: 1`, and the versioned surface lives under /api/v1.
"""
from __future__ import annotations

from app.main import API_VERSION, app
from fastapi.testclient import TestClient

client = TestClient(app)

HEADER = "x-medisaathi-api-version"


def test_constant_is_one():
    assert API_VERSION == "1"


def test_every_response_carries_the_version_header():
    for path in ("/healthz", "/readyz", "/metrics"):
        res = client.get(path)
        assert res.headers.get(HEADER) == "1", path
    # An error response (unauthenticated write / unknown path) is stamped too.
    res = client.post("/api/v1/consent", json={})
    assert res.headers.get(HEADER) == "1"
    res = client.get("/api/v1/does-not-exist")
    assert res.status_code == 404
    assert res.headers.get(HEADER) == "1"


def test_v1_router_is_mounted_under_api_v1():
    from app.routers.api import router

    assert router.prefix == "/api/v1"
