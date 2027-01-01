"""Tests for the read-only data-age inventory (tools/retention_report.py, P3-18).

Pins: bucketing against an as-of instant (<=30 d, 31-365 d, >365 d, future),
null/undated rows counted but not bucketed, tables without createdAt reported
as undated, empty tables give zeros and null oldest/newest, the database is
opened read-only and nothing is deleted, and a missing DB exits 2.
"""
from __future__ import annotations

import importlib.util
import json
import sqlite3
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest

REPO = Path(__file__).resolve().parents[3]
TOOL = REPO / "tools" / "retention_report.py"


def _load():
    name = "retention_report"
    if name in sys.modules:
        return sys.modules[name]
    spec = importlib.util.spec_from_file_location(name, TOOL)
    mod = importlib.util.module_from_spec(spec)
    sys.modules[name] = mod
    assert spec.loader is not None
    spec.loader.exec_module(mod)
    return mod


@pytest.fixture(scope="module")
def tool():
    return _load()


NOW = datetime(2026, 12, 31, 12, 0, tzinfo=timezone.utc)


def _ms(dt: datetime) -> int:
    return int(dt.timestamp() * 1000)


@pytest.fixture()
def db_path(tmp_path):
    path = tmp_path / "age.db"
    conn = sqlite3.connect(path)
    conn.execute("CREATE TABLE Patient (id TEXT PRIMARY KEY, createdAt INTEGER)")
    conn.execute("CREATE TABLE AuditLog (id TEXT PRIMARY KEY, createdAt INTEGER)")
    conn.execute("CREATE TABLE EmptyTable (id TEXT PRIMARY KEY, createdAt INTEGER)")
    conn.execute("CREATE TABLE Meta (k TEXT, v TEXT)")
    conn.execute("CREATE TABLE _prisma_migrations (id TEXT)")
    rows = [
        ("p1", _ms(NOW - timedelta(days=10))),
        ("p2", _ms(NOW - timedelta(days=29))),
        ("p3", _ms(NOW - timedelta(days=200))),
        ("p4", _ms(NOW - timedelta(days=400))),
        ("p5", _ms(NOW + timedelta(days=2))),
        ("p6", None),
    ]
    conn.executemany("INSERT INTO Patient VALUES (?, ?)", rows)
    conn.execute("INSERT INTO AuditLog VALUES ('a1', ?)", (_ms(NOW - timedelta(days=1)),))
    conn.execute("INSERT INTO Meta VALUES ('k', 'v')")
    conn.commit()
    conn.close()
    return path


def test_buckets_nulls_and_undated_tables(tool, db_path):
    report = tool.build_report(db_path, NOW)
    patient = report["tables"]["Patient"]
    assert patient["total"] == 6
    assert patient["dated"] == 5
    assert patient["undated_rows"] == 1
    assert patient["buckets"] == {"le_30d": 2, "d31_365": 1, "gt_365": 1, "future": 1}
    assert patient["oldest"].startswith("2025-11-26")
    assert patient["newest"].startswith("2027-01-02")

    audit = report["tables"]["AuditLog"]
    assert audit["buckets"] == {"le_30d": 1, "d31_365": 0, "gt_365": 0, "future": 0}
    assert audit["oldest"].startswith("2026-12-30")

    empty = report["tables"]["EmptyTable"]
    assert empty["total"] == 0 and empty["dated"] == 0
    assert empty["oldest"] is None and empty["newest"] is None

    # Tables without createdAt are listed, not bucketed; internal tables skipped.
    assert "Meta" in report["undatedTables"]
    assert "_prisma_migrations" not in report["tables"]
    assert "_prisma_migrations" not in report["undatedTables"]
    assert report["note"].startswith("READ-ONLY")


def test_report_is_read_only_and_never_deletes(tool, db_path):
    conn = sqlite3.connect(db_path)
    before = {
        t: conn.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0]
        for t in ("Patient", "AuditLog", "Meta")
    }
    conn.close()
    tool.build_report(db_path, NOW)
    tool.build_report(db_path, NOW - timedelta(days=500))
    conn = sqlite3.connect(db_path)
    after = {
        t: conn.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0]
        for t in ("Patient", "AuditLog", "Meta")
    }
    conn.close()
    assert before == after == {"Patient": 6, "AuditLog": 1, "Meta": 1}


def test_cli_json_and_text_and_missing_db(tool, db_path, capsys):
    assert tool.main(["--db", str(db_path), "--json", "--now", "2026-12-31T12:00:00+00:00"]) == 0
    payload = json.loads(capsys.readouterr().out)
    assert payload["tables"]["Patient"]["buckets"]["gt_365"] == 1
    assert payload["asOf"].startswith("2026-12-31T12:00:00")

    assert tool.main(["--db", str(db_path), "--now", "2026-12-31T12:00:00+00:00"]) == 0
    text = capsys.readouterr().out
    assert "READ-ONLY" in text
    assert "Patient" in text
    assert "NOT implemented" in text

    assert tool.main(["--db", str(db_path) + ".missing"]) == 2
    assert "ERROR" in capsys.readouterr().err


def test_cli_invalid_and_naive_now(tool, db_path, capsys):
    assert tool.main(["--db", str(db_path), "--now", "not-a-date"]) == 2
    assert "ERROR" in capsys.readouterr().err

    # A naive --now is read as UTC, never as the host's local time.
    assert tool.main(["--db", str(db_path), "--json", "--now", "2026-12-31"]) == 0
    payload = json.loads(capsys.readouterr().out)
    assert payload["asOf"].startswith("2026-12-31T00:00:00")

    naive = tool.build_report(db_path, datetime(2026, 12, 31, 12, 0))
    assert naive["asOf"].startswith("2026-12-31T12:00:00")
