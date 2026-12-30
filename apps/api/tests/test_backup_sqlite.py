"""Tests for the SQLite backup / restore utility (tools/backup_sqlite.py).

WHY THESE EXIST
---------------
`docs/BACKUP_AND_RECOVERY.md` recorded that the repository had no backup
tooling and that copying a live WAL database is not a safe backup. These tests
prove the utility produces a consistent snapshot of a WAL-mode database while
another connection holds it open, that a tampered backup is detected, and that
restore round-trips the data. They use synthetic rows only — never patient data.
"""
from __future__ import annotations

import sqlite3
import sys
from pathlib import Path

import pytest

REPO = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(REPO))
from tools import backup_sqlite as bs  # noqa: E402


def _make_wal_db(path: Path) -> sqlite3.Connection:
    """Create a WAL-mode db with one row and keep the connection open.

    Keeping it open (and NOT checkpointing) is the point: a naive file copy
    could miss this committed row.
    """
    con = sqlite3.connect(path)
    con.execute("PRAGMA journal_mode=WAL")
    con.execute("CREATE TABLE note (id INTEGER PRIMARY KEY, body TEXT)")
    con.execute("INSERT INTO note (body) VALUES ('synthetic row')")
    con.commit()
    return con


def _make_relational_wal_db(path: Path) -> sqlite3.Connection:
    """A small relational WAL database with text, integer and duplicate rows."""
    con = sqlite3.connect(path)
    con.execute("PRAGMA journal_mode=WAL")
    con.execute("PRAGMA foreign_keys=ON")
    con.executescript(
        """
        CREATE TABLE parent (id INTEGER PRIMARY KEY, label TEXT NOT NULL);
        CREATE TABLE child (
          id INTEGER PRIMARY KEY,
          parent_id INTEGER NOT NULL REFERENCES parent(id),
          weight REAL
        );
        CREATE TABLE note (body TEXT);
        """
    )
    con.execute("INSERT INTO parent (id, label) VALUES (1, 'synthetic parent')")
    con.execute("INSERT INTO child (id, parent_id, weight) VALUES (1, 1, 2.5)")
    con.execute("INSERT INTO child (id, parent_id, weight) VALUES (2, 1, NULL)")
    con.executemany("INSERT INTO note (body) VALUES (?)", [("same",), ("same",), ("other",)])
    con.commit()
    return con


def test_backup_of_open_wal_database_contains_committed_rows(tmp_path):
    src_path = tmp_path / "src.db"
    src = _make_wal_db(src_path)
    try:
        dest = tmp_path / "out" / "backup.db"
        manifest = bs.backup(src_path, dest)
        assert dest.exists()
        # read the copy independently
        con = sqlite3.connect(dest)
        try:
            rows = con.execute("SELECT body FROM note").fetchall()
        finally:
            con.close()
        assert rows == [("synthetic row",)]
        assert manifest["format"] == "sqlite-online-backup-v1"
        assert manifest["sha256"] == bs._sha256(dest)
        assert (dest.parent / "backup.db.manifest.json").exists()
    finally:
        src.close()


def test_backup_refuses_to_overwrite_existing_file(tmp_path):
    src_path = tmp_path / "src.db"
    src = _make_wal_db(src_path)
    try:
        dest = tmp_path / "b.db"
        bs.backup(src_path, dest)
        with pytest.raises(FileExistsError):
            bs.backup(src_path, dest)
    finally:
        src.close()


def test_verify_passes_on_fresh_backup(tmp_path):
    src_path = tmp_path / "src.db"
    src = _make_wal_db(src_path)
    try:
        dest = tmp_path / "b.db"
        bs.backup(src_path, dest)
        ok, reason = bs.verify(dest)
        assert ok, reason
    finally:
        src.close()


def test_verify_detects_a_tampered_backup(tmp_path):
    src_path = tmp_path / "src.db"
    src = _make_wal_db(src_path)
    try:
        dest = tmp_path / "b.db"
        bs.backup(src_path, dest)
        data = bytearray(dest.read_bytes())
        data[len(data) // 2] ^= 0xFF
        dest.write_bytes(bytes(data))
        ok, reason = bs.verify(dest)
        assert not ok
        # replacing a non-page byte may still fail integrity/hash; the hash must differ
        assert "sha256" in reason or "integrity" in reason or "not a readable" in reason
    finally:
        src.close()


def test_restore_round_trips_rows(tmp_path):
    src_path = tmp_path / "src.db"
    src = _make_wal_db(src_path)
    try:
        dest = tmp_path / "b.db"
        bs.backup(src_path, dest)
        restored = tmp_path / "restored.db"
        bs.restore(dest, restored)
        con = sqlite3.connect(restored)
        try:
            assert con.execute("SELECT body FROM note").fetchall() == [("synthetic row",)]
        finally:
            con.close()
    finally:
        src.close()


def test_restore_refuses_to_overwrite_without_force(tmp_path):
    src_path = tmp_path / "src.db"
    src = _make_wal_db(src_path)
    try:
        dest = tmp_path / "b.db"
        bs.backup(src_path, dest)
        existing = tmp_path / "existing.db"
        existing.write_bytes(b"not a db")
        with pytest.raises(FileExistsError):
            bs.restore(dest, existing)
        bs.restore(dest, existing, force=True)
    finally:
        src.close()


def test_verify_missing_backup_is_false(tmp_path):
    ok, _ = bs.verify(tmp_path / "nope.db")
    assert not ok


def test_drill_backs_up_and_restores_schema_and_rows(tmp_path):
    source_path = tmp_path / "relational.db"
    source = _make_relational_wal_db(source_path)
    try:
        report = bs.drill(source_path)
        assert report["format"] == "sqlite-restore-drill-v1"
        assert report["ok"] is True
        assert all(report["checks"].values())
        assert report["schema_sha256"]["backup"] == report["schema_sha256"]["restored"]
        assert report["tables"]["backup"] == report["tables"]["restored"]
        assert report["tables"]["backup"]["parent"]["rows"] == 1
        assert report["tables"]["backup"]["child"]["rows"] == 2
        assert report["tables"]["backup"]["note"]["rows"] == 3
        assert report["foreign_key_violations"] == {"backup": 0, "restored": 0}
        # The drill uses throwaway files: nothing spills into the source folder.
        assert sorted(p.name for p in tmp_path.iterdir() if not p.name.startswith("relational.db")) == []
        # The live source remains usable and unchanged by the read-only snapshot.
        assert source.execute("SELECT label FROM parent").fetchall() == [("synthetic parent",)]
    finally:
        source.close()


def test_drill_reports_a_foreign_key_violation(tmp_path):
    source_path = tmp_path / "orphan.db"
    source = sqlite3.connect(source_path)
    source.execute("PRAGMA journal_mode=WAL")
    source.execute("PRAGMA foreign_keys=OFF")
    source.executescript(
        """
        CREATE TABLE parent (id INTEGER PRIMARY KEY);
        CREATE TABLE child (id INTEGER PRIMARY KEY, parent_id INTEGER NOT NULL REFERENCES parent(id));
        INSERT INTO child (id, parent_id) VALUES (1, 999);
        """
    )
    source.commit()
    try:
        report = bs.drill(source_path)
    finally:
        source.close()
    assert report["ok"] is False
    assert report["checks"]["schema_equal"] is True
    assert report["checks"]["row_counts_equal"] is True
    assert report["checks"]["data_equal"] is True
    assert report["checks"]["foreign_key_check_clean"] is False
    assert report["foreign_key_violations"] == {"backup": 1, "restored": 1}
