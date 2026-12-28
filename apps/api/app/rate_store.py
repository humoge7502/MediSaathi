"""Rate-limit stores for the API tier (SEC-005).

Two implementations behind one ``allow(key)`` shape:

* ``SlidingWindowLimiter`` — the original per-process in-memory limiter. Fast,
  zero dependency, but a deployment of N workers gives every client N budgets.
* ``SqliteSharedLimiter`` — an opt-in limiter backed by a SQLite table, so
  every worker process on the same host (or sharing the same database file)
  draws from ONE budget. Enabled with ``MEDISAATHI_RATE_STORE=sqlite``.

What the shared store is and is not
-----------------------------------
* It is single-host / shared-file sharing. Cross-host sharing needs a network
  store (Redis or similar) and is NOT implemented here — the tracker
  (P3-6) and ``docs/TECH_DEBT.md`` (TD-18) keep that part open.
* Buckets are keyed by HMAC-SHA256(namespace, client key) under a deployment
  secret, so no raw client address is written to disk. If the store is
  enabled without a shared secret (>= 16 chars in
  ``MEDISAATHI_RATE_KEY_SECRET``) the factory falls back to memory: workers
  with different random secrets would silently fail to share budgets, which
  is worse than an explicit per-process posture.
* It uses the wall clock, because a shared store needs comparable timestamps
  (``time.monotonic()`` is meaningless across processes and resets on boot).
  A clock step can shorten or lengthen one window; that is acceptable for a
  rate limit and is called out here rather than hidden.
* If SQLite raises while the shared store is consulted, the limiter falls back
  to a per-process in-memory limiter for a cooldown period and counts the
  event (``shared_failures``). A store outage must neither drop the ceiling
  entirely nor take the clinical API down. This is a degraded mode, not
  fail-open.
* The web tier (``apps/web/src/proxy.ts``) now has the same opt-in SQLite
  shared store (Prisma ``RateLimitHit``, 2026-12-28); its default remains
  in-process memory. This module covers the FastAPI tier only.
"""
from __future__ import annotations

import hashlib
import hmac
import os
import sqlite3
import threading
import time
from collections import defaultdict, deque

from .db import apply_pragmas

BUSY_TIMEOUT_MS = 5000
STALE_AFTER_S = 3600
CLEANUP_EVERY = 256
RETRY_COOLDOWN_S = 30
_MIN_SECRET_LEN = 16

_SCHEMA = (
    "CREATE TABLE IF NOT EXISTS rate_limit_hits ("
    "id INTEGER PRIMARY KEY, "
    "bucket TEXT NOT NULL, "
    "hit_at REAL NOT NULL)"
)
_INDEX = (
    "CREATE INDEX IF NOT EXISTS idx_rate_limit_hits_bucket_at "
    "ON rate_limit_hits (bucket, hit_at)"
)


class SlidingWindowLimiter:
    """Fixed-memory sliding window: one deque of timestamps per client key.

    Memory policy (red-team hardened): when the key table exceeds MAX_KEYS,
    the OLDEST keys are evicted (approx-LRU via dict insertion order) instead
    of flushing every bucket. The old clear-all policy let an attacker spraying
    spoofed keys reset everyone's budgets at once - a denial-of-service against
    the limiter itself.
    """

    MAX_KEYS = 10_000
    EVICT_BATCH = 1_000

    def __init__(self, limit: int, window_s: int) -> None:
        self.limit = limit
        self.window = window_s
        self._hits: dict[str, deque[float]] = defaultdict(deque)

    def allow(self, key: str, now: float | None = None) -> bool:
        now = time.monotonic() if now is None else now
        q = self._hits.get(key)
        if q is not None:  # touch => mark as recently used (re-insert at end)
            del self._hits[key]
            self._hits[key] = q
        else:
            q = self._hits[key]
        cutoff = now - self.window
        while q and q[0] <= cutoff:
            q.popleft()
        if len(q) >= self.limit:
            return False
        q.append(now)
        if len(self._hits) > self.MAX_KEYS:  # pragma: no cover - abuse guard
            for oldest in list(self._hits)[: self.EVICT_BATCH]:
                self._hits.pop(oldest, None)
        return True


class SqliteSharedLimiter:
    """Sliding-window limiter whose buckets live in a SQLite table.

    ``allow`` runs one ``BEGIN IMMEDIATE`` transaction per call: delete the
    bucket's expired hits, count the rest, insert the new hit when under the
    limit, commit. SQLite's single-writer lock makes the count-and-insert
    atomic across worker processes; ``busy_timeout`` bounds contention.
    ``limit`` and ``window`` are read on every call because the middleware
    re-reads policy onto its limiters per request.
    """

    def __init__(
        self,
        *,
        namespace: str,
        limit: int,
        window_s: int,
        db_path: str,
        key_secret: str,
        fallback: SlidingWindowLimiter | None = None,
    ) -> None:
        if not key_secret or len(key_secret) < _MIN_SECRET_LEN:
            raise ValueError("shared rate limiter needs a key secret of at least 16 characters")
        self.namespace = namespace
        self.limit = limit
        self.window = window_s
        self._db_path = db_path
        self._key_secret = key_secret.encode("utf-8")
        self._fallback = fallback or SlidingWindowLimiter(limit, window_s)
        self._lock = threading.Lock()
        self._calls = 0
        self._retry_after: float | None = None
        self.shared_failures = 0
        self._init_store()

    def _init_store(self) -> None:
        conn = sqlite3.connect(self._db_path, timeout=BUSY_TIMEOUT_MS / 1000)
        try:
            apply_pragmas(conn)
            conn.execute(_SCHEMA)
            conn.execute(_INDEX)
            conn.commit()
        finally:
            conn.close()

    def _bucket(self, key: str) -> str:
        # HMAC, not a bare hash: a hash of a client address is trivially
        # brute-forced over the IPv4 space; only the deployment secret makes
        # the stored value non-reversible.
        msg = (self.namespace + "\x00" + key).encode("utf-8")
        return hmac.new(self._key_secret, msg, hashlib.sha256).hexdigest()

    def allow(self, key: str, now: float | None = None) -> bool:
        clock = time.monotonic()
        if self._retry_after is not None and clock < self._retry_after:
            return self._fallback.allow(key, now)
        wall = time.time() if now is None else now
        try:
            allowed = self._allow_shared(key, wall)
        except sqlite3.Error:
            # Degrade to the per-process limiter for a cooldown, then retry the
            # shared store. Counted so a broken store is observable.
            self.shared_failures += 1
            self._retry_after = clock + RETRY_COOLDOWN_S
            return self._fallback.allow(key, now)
        self._retry_after = None
        return allowed

    def _allow_shared(self, key: str, now: float) -> bool:
        bucket = self._bucket(key)
        cutoff = now - float(self.window)
        conn = sqlite3.connect(self._db_path, timeout=BUSY_TIMEOUT_MS / 1000)
        try:
            conn.execute(f"PRAGMA busy_timeout={BUSY_TIMEOUT_MS}")
            conn.execute("BEGIN IMMEDIATE")
            conn.execute(
                "DELETE FROM rate_limit_hits WHERE bucket = ? AND hit_at <= ?",
                (bucket, cutoff),
            )
            count = conn.execute(
                "SELECT COUNT(*) FROM rate_limit_hits WHERE bucket = ?", (bucket,)
            ).fetchone()[0]
            allowed = count < int(self.limit)
            if allowed:
                conn.execute(
                    "INSERT INTO rate_limit_hits (bucket, hit_at) VALUES (?, ?)",
                    (bucket, now),
                )
                self._maybe_cleanup(conn, now)
            conn.commit()
        except sqlite3.Error:
            # Roll back explicitly; the connection is closed in finally.
            try:
                conn.rollback()
            except sqlite3.Error:  # pragma: no cover - best effort
                pass
            raise
        finally:
            conn.close()
        return bool(allowed)

    def _maybe_cleanup(self, conn: sqlite3.Connection, now: float) -> None:
        """Occasionally drop rows left behind by buckets that stopped calling.

        Runs inside the caller's write transaction, so no extra lock is taken.
        A row is stale once it is older than both the current window and the
        cleanup horizon (whichever is larger), so an unusually long window is
        never truncated early.
        """
        with self._lock:
            self._calls += 1
            due = self._calls % CLEANUP_EVERY == 0
        if not due:
            return
        stale_before = now - max(STALE_AFTER_S, float(self.window))
        conn.execute("DELETE FROM rate_limit_hits WHERE hit_at <= ?", (stale_before,))


def build_limiter(
    namespace: str,
    limit: int,
    window_s: int,
    store: str | None = None,
    *,
    db_path: str | None = None,
    key_secret: str | None = None,
) -> SlidingWindowLimiter | SqliteSharedLimiter:
    """Construct the limiter for one request class (read or write).

    ``store`` defaults to ``MEDISAATHI_RATE_STORE`` (unset/empty => memory).
    ``sqlite`` returns a shared limiter only when a database path and a
    >= 16-char secret are available; otherwise it returns the in-memory
    limiter. A misconfigured shared store is a per-process limiter, never a
    silently unshared "shared" store.
    """
    mode = (store if store is not None else os.environ.get("MEDISAATHI_RATE_STORE", "memory")).strip().lower()
    if mode != "sqlite":
        return SlidingWindowLimiter(limit, window_s)
    path = db_path if db_path is not None else os.environ.get(
        "MEDISAATHI_RATE_DB_PATH",
        os.environ.get(
            "MEDISAATHI_DB_PATH",
            os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "medisaathi.db"),
        ),
    )
    secret = key_secret if key_secret is not None else os.environ.get("MEDISAATHI_RATE_KEY_SECRET", "")
    if not path or not secret or len(secret) < _MIN_SECRET_LEN:
        return SlidingWindowLimiter(limit, window_s)
    try:
        return SqliteSharedLimiter(
            namespace=namespace,
            limit=limit,
            window_s=window_s,
            db_path=path,
            key_secret=secret,
        )
    except (sqlite3.Error, OSError):
        return SlidingWindowLimiter(limit, window_s)
