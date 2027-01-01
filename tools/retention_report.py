#!/usr/bin/env python3
"""Read-only data-age inventory for the product SQLite database (tracker P3-18).

The mandate asks for data retention and deletion workflows (Phase Three).
This tool is the **inventory** half only: it reports how old the rows in each
Prisma table are. It never deletes anything and it does not decide a retention
schedule — the schedule is an open privacy decision (docs/HUMAN_REQUIRED_DECISIONS.md,
docs/DATA_RETENTION.md) because erasure conflicts with the tamper-evident audit
chain and the record-keeping rationale is a policy choice, not an engineering one.

For every table that has a ``createdAt`` column it reports: total rows, dated
rows, an age distribution (<=30 d / 31-365 d / >365 d / future relative to the
as-of instant) and the oldest and newest timestamps. Tables without a
``createdAt`` column are listed as undated.

Usage:
    python tools/retention_report.py [--db PATH] [--json] [--now ISO8601]

Exit codes: 0 report printed, 2 database missing/unreadable.
"""
from __future__ import annotations

import argparse
import json
import sqlite3
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_DB = ROOT / "apps" / "web" / "db" / "custom.db"

SKIP_PREFIXES = ("sqlite_", "_")
SKIP_TABLES = {"_prisma_migrations"}
BUCKETS = ("le_30d", "d31_365", "gt_365", "future")


def _quote_identifier(name: str) -> str:
    """Quote a table name read from sqlite_master for a metadata query."""
    return '"' + name.replace('"', '""') + '"'


def _parse_now(raw: str | None) -> datetime | None:
    """Parse --now as an aware UTC instant; a naive value is UTC, never local."""
    if not raw:
        return None
    parsed = datetime.fromisoformat(raw.replace("Z", "+00:00"))
    return parsed if parsed.tzinfo is not None else parsed.replace(tzinfo=timezone.utc)


def _parse_created(value) -> datetime | None:
    """Prisma SQLite stores DateTime as epoch milliseconds; tolerate ISO text too."""
    if value is None:
        return None
    if isinstance(value, (int, float)):
        return datetime.fromtimestamp(value / 1000.0, tz=timezone.utc)
    if isinstance(value, str):
        text = value.strip()
        if not text:
            return None
        try:
            if text.lstrip("-").isdigit():
                return datetime.fromtimestamp(int(text) / 1000.0, tz=timezone.utc)
            return datetime.fromisoformat(text.replace("Z", "+00:00")).astimezone(timezone.utc)
        except ValueError:
            return None
    return None


def build_report(db_path: str | Path, now: datetime | None = None) -> dict:
    db_path = Path(db_path)
    if not db_path.exists():
        raise FileNotFoundError(str(db_path))
    base = now or datetime.now(timezone.utc)
    if base.tzinfo is None:
        base = base.replace(tzinfo=timezone.utc)
    as_of = base.astimezone(timezone.utc)
    cutoff_30 = as_of - timedelta(days=30)
    cutoff_365 = as_of - timedelta(days=365)

    conn = sqlite3.connect(db_path.resolve().as_uri() + "?mode=ro", uri=True)
    try:
        names = [
            r[0]
            for r in conn.execute(
                "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name"
            ).fetchall()
        ]
        tables: dict[str, dict] = {}
        undated: list[str] = []
        for name in names:
            if name in SKIP_TABLES or name.startswith(SKIP_PREFIXES):
                continue
            quoted = _quote_identifier(name)
            cols = [r[1] for r in conn.execute(f"PRAGMA table_info({quoted})").fetchall()]  # nosec B608 - identifier is quoted from sqlite_master
            if "createdAt" not in cols:
                undated.append(name)
                continue
            total = conn.execute(f"SELECT COUNT(*) FROM {quoted}").fetchone()[0]  # nosec B608 - identifier is quoted from sqlite_master
            rows = conn.execute(f"SELECT createdAt FROM {quoted}").fetchall()  # nosec B608 - identifier is quoted from sqlite_master
            buckets = {b: 0 for b in BUCKETS}
            dated = 0
            oldest: datetime | None = None
            newest: datetime | None = None
            for (raw,) in rows:
                dt = _parse_created(raw)
                if dt is None:
                    continue
                dated += 1
                if dt > as_of:
                    buckets["future"] += 1
                elif dt >= cutoff_30:
                    buckets["le_30d"] += 1
                elif dt >= cutoff_365:
                    buckets["d31_365"] += 1
                else:
                    buckets["gt_365"] += 1
                if oldest is None or dt < oldest:
                    oldest = dt
                if newest is None or dt > newest:
                    newest = dt
            tables[name] = {
                "total": total,
                "dated": dated,
                "undated_rows": total - dated,
                "buckets": buckets,
                "oldest": oldest.isoformat() if oldest else None,
                "newest": newest.isoformat() if newest else None,
            }
    finally:
        conn.close()
    return {
        "db": str(db_path),
        "asOf": as_of.isoformat(),
        "tables": tables,
        "undatedTables": undated,
        "note": "READ-ONLY inventory. No rows were deleted. No retention schedule is applied.",
    }


def render_text(report: dict) -> str:
    lines = [
        "Data-age inventory — READ-ONLY, no rows are deleted, no retention schedule applied",
        f"db:    {report['db']}",
        f"as of: {report['asOf']}",
        "",
        f"{'table':28s} {'total':>7s} {'dated':>7s} {'<=30d':>6s} {'31-365d':>8s} {'>365d':>6s} {'future':>6s}  {'oldest':25s} newest",
    ]
    for name in sorted(report["tables"]):
        t = report["tables"][name]
        b = t["buckets"]
        lines.append(
            f"{name:28s} {t['total']:7d} {t['dated']:7d} {b['le_30d']:6d} {b['d31_365']:8d} "
            f"{b['gt_365']:6d} {b['future']:6d}  {(t['oldest'] or '-'):25s} {t['newest'] or '-'}"
        )
    undated = report["undatedTables"]
    lines.append("")
    lines.append(f"tables with a createdAt column: {len(report['tables'])}")
    lines.append(
        "tables without a createdAt column (not dated, not counted): "
        + (", ".join(undated) if undated else "none")
    )
    lines.append(
        "Retention schedule and deletion workflow are NOT implemented (tracker P3-5; docs/DATA_RETENTION.md)."
    )
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Read-only data-age inventory (no deletion).")
    ap.add_argument("--db", default=str(DEFAULT_DB), help="SQLite database path (default: %(default)s)")
    ap.add_argument("--json", action="store_true", help="print the report as JSON")
    ap.add_argument("--now", default=None, help="as-of instant, ISO 8601 (default: now UTC)")
    args = ap.parse_args(argv)
    try:
        now = _parse_now(args.now)
    except ValueError:
        print(f"ERROR: invalid --now value: {args.now}", file=sys.stderr)
        return 2
    try:
        report = build_report(args.db, now)
    except (FileNotFoundError, sqlite3.Error) as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2
    if args.json:
        print(json.dumps(report, indent=2, ensure_ascii=False))
    else:
        print(render_text(report))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
