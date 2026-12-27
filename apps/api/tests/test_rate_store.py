"""Tests for the optional shared-store rate limiter (SEC-005).

The in-memory limiter gives each worker its own budget. These tests pin the
shared SQLite limiter's actual properties: two limiter instances (standing in
for two worker processes) draw from one budget, namespaces/clients/secrets do
not collide, raw client addresses are never stored, window expiry reopens the
budget, concurrent callers cannot exceed the limit, and a broken store degrades
to the in-memory limiter rather than dropping the ceiling or the request.
"""
from __future__ import annotations

import hashlib
import hmac
import sqlite3
from concurrent.futures import ThreadPoolExecutor

from app.rate_store import (
    CLEANUP_EVERY,
    STALE_AFTER_S,
    SlidingWindowLimiter,
    SqliteSharedLimiter,
    build_limiter,
)

SECRET = "test-rate-key-secret-0123456789"


def shared(tmp_path, *, namespace="write", limit=3, window_s=60, secret=SECRET, name="rates.db"):
    return SqliteSharedLimiter(
        namespace=namespace,
        limit=limit,
        window_s=window_s,
        db_path=str(tmp_path / name),
        key_secret=secret,
    )


# ---------------------------------------------------------------- sharing
def test_two_instances_share_one_budget(tmp_path) -> None:
    worker_a = shared(tmp_path, limit=3)
    worker_b = shared(tmp_path, limit=3)
    assert [worker_a.allow("198.51.100.7", now=1000.0) for _ in range(3)] == [True, True, True]
    # The fourth request lands on a DIFFERENT worker instance and must still be
    # refused: the budget lives in the table, not in either object.
    assert worker_b.allow("198.51.100.7", now=1000.5) is False
    # ...and another client on worker B still has its own budget.
    assert worker_b.allow("198.51.100.8", now=1000.5) is True


def test_namespaces_are_independent(tmp_path) -> None:
    writes = shared(tmp_path, namespace="write", limit=2)
    reads = shared(tmp_path, namespace="read", limit=2)
    assert writes.allow("k", now=1000.0) is True
    assert writes.allow("k", now=1000.1) is True
    assert writes.allow("k", now=1000.2) is False
    # Exhausting the write bucket must not consume the read bucket.
    assert reads.allow("k", now=1000.2) is True


def test_distinct_clients_are_independent(tmp_path) -> None:
    lim = shared(tmp_path, limit=1)
    assert lim.allow("client-a", now=1000.0) is True
    assert lim.allow("client-a", now=1000.1) is False
    assert lim.allow("client-b", now=1000.1) is True


def test_window_expiry_reopens_budget(tmp_path) -> None:
    lim = shared(tmp_path, limit=2, window_s=60)
    assert lim.allow("k", now=1000.0) is True
    assert lim.allow("k", now=1000.5) is True
    assert lim.allow("k", now=1059.9) is False
    # At exactly 60 s after the first hit, that hit is outside the window.
    assert lim.allow("k", now=1060.0) is True
    assert lim.allow("k", now=1060.1) is False


def test_identical_timestamps_count_separately(tmp_path) -> None:
    lim = shared(tmp_path, limit=2)
    assert lim.allow("k", now=1234.5) is True
    assert lim.allow("k", now=1234.5) is True
    assert lim.allow("k", now=1234.5) is False


def test_limit_and_window_changes_apply_immediately(tmp_path) -> None:
    lim = shared(tmp_path, limit=5)
    assert lim.allow("k", now=1000.0) is True
    assert lim.allow("k", now=1000.1) is True
    lim.limit = 2
    assert lim.allow("k", now=1000.2) is False
    lim.limit = 3
    lim.window = 10
    assert lim.allow("k", now=1020.0) is True  # old hits are outside 10 s


# ---------------------------------------------------------------- privacy
def test_raw_client_key_is_never_stored(tmp_path) -> None:
    lim = shared(tmp_path, limit=5)
    raw = "203.0.113.9"
    assert lim.allow(raw, now=1000.0) is True
    with sqlite3.connect(str(tmp_path / "rates.db")) as conn:
        rows = conn.execute("SELECT DISTINCT bucket FROM rate_limit_hits").fetchall()
    assert len(rows) == 1
    stored = rows[0][0]
    assert raw not in stored
    assert "203.0.113" not in stored
    expected = hmac.new(SECRET.encode(), ("write\x00" + raw).encode(), hashlib.sha256).hexdigest()
    assert stored == expected


def test_different_secrets_do_not_collide(tmp_path) -> None:
    a = shared(tmp_path, limit=1, secret="secret-aaaaaaaaaaaaaaaaaaaa")
    b = shared(tmp_path, limit=1, secret="secret-bbbbbbbbbbbbbbbbbbbb")
    assert a.allow("k", now=1000.0) is True
    assert a.allow("k", now=1000.1) is False
    # Different deployment secret => different bucket digest => independent
    # budget. This is why switching secrets resets every bucket, and why the
    # secret must be shared by the workers.
    assert b.allow("k", now=1000.1) is True


# ---------------------------------------------------------------- concurrency
def test_concurrent_threads_share_one_budget(tmp_path) -> None:
    lim = shared(tmp_path, limit=10)
    with ThreadPoolExecutor(max_workers=8) as pool:
        results = list(pool.map(lambda _: lim.allow("hot", now=1000.0), range(40)))
    assert sum(results) == 10
    assert lim.shared_failures == 0  # no lock error was papered over


# ---------------------------------------------------------------- cleanup
def test_stale_rows_are_cleaned_up(tmp_path) -> None:
    lim = shared(tmp_path, limit=500, window_s=60)
    old = 1000.0 - STALE_AFTER_S - 10
    with sqlite3.connect(str(tmp_path / "rates.db")) as conn:
        conn.execute(
            "INSERT INTO rate_limit_hits (bucket, hit_at) VALUES (?, ?)",
            ("abandoned-bucket", old),
        )
    lim._calls = CLEANUP_EVERY - 1
    assert lim.allow("k", now=1000.0) is True
    with sqlite3.connect(str(tmp_path / "rates.db")) as conn:
        remaining = conn.execute(
            "SELECT COUNT(*) FROM rate_limit_hits WHERE bucket = ?", ("abandoned-bucket",)
        ).fetchone()[0]
    assert remaining == 0


# ---------------------------------------------------------------- degradation
def test_shared_store_failure_degrades_to_memory_then_cools_down(tmp_path) -> None:
    lim = shared(tmp_path, limit=2)
    assert lim.allow("prior-shared", now=1000.0) is True  # shared store works
    lim._db_path = str(tmp_path)  # a directory: SQLite cannot open it as a DB
    # The request is still served, the ceiling still applies (via the
    # per-process fallback), and the failure is counted exactly once.
    # A degraded bucket starts empty in the fallback (the shared hits are not
    # replayed), so this client gets a fresh process-local budget of two.
    assert lim.allow("k", now=1000.0) is True
    assert lim.allow("k", now=1000.1) is True
    assert lim.allow("k", now=1000.2) is False
    assert lim.shared_failures == 1
    assert lim.allow("k", now=1000.3) is False
    assert lim.shared_failures == 1  # still inside the cooldown


# ---------------------------------------------------------------- factory
def test_factory_defaults_to_memory(tmp_path) -> None:
    assert isinstance(build_limiter("write", 5, 60), SlidingWindowLimiter)
    assert isinstance(build_limiter("write", 5, 60, "memory"), SlidingWindowLimiter)


def test_factory_requires_secret_for_sqlite(tmp_path) -> None:
    path = str(tmp_path / "r.db")
    assert isinstance(build_limiter("write", 5, 60, "sqlite", db_path=path), SlidingWindowLimiter)
    assert isinstance(
        build_limiter("write", 5, 60, "sqlite", db_path=path, key_secret="too-short"),
        SlidingWindowLimiter,
    )
    assert not (tmp_path / "r.db").exists()


def test_factory_returns_shared_limiter_with_path_and_secret(tmp_path) -> None:
    lim = build_limiter("write", 5, 60, "sqlite", db_path=str(tmp_path / "r.db"), key_secret=SECRET)
    assert isinstance(lim, SqliteSharedLimiter)


def test_factory_falls_back_when_db_is_unopenable(tmp_path) -> None:
    bad = str(tmp_path / "missing-dir" / "r.db")
    lim = build_limiter("write", 5, 60, "sqlite", db_path=bad, key_secret=SECRET)
    assert isinstance(lim, SlidingWindowLimiter)
    # The fallback still enforces its limit.
    assert [lim.allow("k") for _ in range(6)] == [True, True, True, True, True, False]


def test_factory_reads_store_settings_from_environment(tmp_path, monkeypatch) -> None:
    monkeypatch.setenv("MEDISAATHI_RATE_STORE", "sqlite")
    monkeypatch.setenv("MEDISAATHI_RATE_DB_PATH", str(tmp_path / "env.db"))
    monkeypatch.setenv("MEDISAATHI_RATE_KEY_SECRET", SECRET)
    assert isinstance(build_limiter("read", 4, 60), SqliteSharedLimiter)
    monkeypatch.setenv("MEDISAATHI_RATE_STORE", " memory ")  # whitespace tolerated
    assert isinstance(build_limiter("read", 4, 60), SlidingWindowLimiter)
