"""API-tier service authentication tests (P3-3 security audit follow-up)."""
from __future__ import annotations

import pytest
from app.main import app
from fastapi.testclient import TestClient

client = TestClient(app)
KEY = "medisaathi-test-api-key-0123456789abcdef"
PROTECTED = "/api/v1/formulary/search?q=warfarin&limit=1"


@pytest.fixture(autouse=True)
def _require_key(monkeypatch):
    """Every test starts with auth enforced and a known test key."""
    monkeypatch.delenv("MEDISAATHI_API_AUTH_DEV_OPEN", raising=False)
    monkeypatch.setenv("MEDISAATHI_API_KEY", KEY)


def _auth(value: str = KEY) -> dict[str, str]:
    return {"Authorization": f"Bearer {value}"}


def test_health_and_readiness_are_public_but_other_routes_refuse_anonymous():
    assert client.get("/healthz").status_code == 200
    assert client.get("/readyz").status_code == 200
    for path in ("/metrics", PROTECTED, "/docs"):
        response = client.get(path)
        assert response.status_code == 401, (path, response.text)
        assert response.json()["ok"] is False
        assert response.headers["www-authenticate"] == "Bearer"
        assert response.headers["x-content-type-options"] == "nosniff"
        assert response.headers.get("x-request-id")
    assert client.post("/api/v1/consent", json={}).status_code == 401


def test_valid_bearer_key_opens_a_protected_route():
    response = client.get(PROTECTED, headers=_auth())
    assert response.status_code == 200
    assert response.json()["ok"] is True


def test_wrong_or_malformed_credentials_do_not_get_in_and_do_not_echo_secrets():
    wrong = "wrong-" + "x" * len(KEY)
    for headers in (
        _auth(wrong),
        {"Authorization": f"Basic {KEY}"},
        {"Authorization": "Bearer"},
        {},
    ):
        response = client.get(PROTECTED, headers=headers)
        assert response.status_code == 401
        assert KEY not in response.text
        assert wrong not in response.text


def test_missing_or_short_key_fails_closed(monkeypatch):
    monkeypatch.delenv("MEDISAATHI_API_KEY", raising=False)
    assert client.get(PROTECTED).status_code == 503
    monkeypatch.setenv("MEDISAATHI_API_KEY", "short-key")
    assert client.get(PROTECTED).status_code == 503
    assert client.get("/healthz").status_code == 200


def test_dev_open_is_explicit_and_skips_the_key_check(monkeypatch):
    monkeypatch.delenv("MEDISAATHI_API_KEY", raising=False)
    monkeypatch.setenv("MEDISAATHI_API_AUTH_DEV_OPEN", "1")
    assert client.get(PROTECTED).status_code == 200


def test_cors_preflight_is_not_blocked_by_the_auth_gate():
    response = client.options(
        PROTECTED,
        headers={
            "Origin": "http://localhost:3000",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert response.status_code == 200
    assert response.headers.get("access-control-allow-origin") == "http://localhost:3000"
