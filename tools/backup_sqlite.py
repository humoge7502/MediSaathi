#!/usr/bin/env python3
"""WAL-safe SQLite backup / restore / verify for MediSaathi's two databases.

WHY THIS EXISTS
---------------
`.env.example` and `docker-compose.yml` put patient data in SQLite files
(`apps/web/db/custom.db` and the API's `medisaathi.db`), both opened in WAL
mode. `docs/BACKUP_AND_RECOVERY.md` records that the repository had **no backup
tooling at all** and that copying a live WAL database with `cp` is not a safe
backup — a committed transaction can sit in the `-wal` sidecar.

This utility uses SQLite's online backup API (`sqlite3.Connection.backup`),
which produces a consistent snapshot even while the source is being written,
and verifies it with `PRAGMA integrity_check`. It is the smallest thing that
makes "we have a backup" a checkable statement.

WHAT IT DOES NOT DO
-------------------
* It does not schedule itself, encrypt the copy, ship it off-host, enforce
  retention, or restrict who can read it. Those need a deployment decision.
* It is not a restore drill of production data: `drill` proves the procedure on
  the source given to it, but automated tests use synthetic rows and there is
  no production deployment.
* It never logs row contents.

USAGE
-----
    python tools/backup_sqlite.py backup  <source.db> <destination.db>
    python tools/backup_sqlite.py verify  <backup.db>
    python tools/backup_sqlite.py restore <backup.db> <destination.db> [--force]
    python tools/backup_sqlite.py drill   <source.db> [--report <report.json>]

`backup` refuses to overwrite an existing destination. It writes a sidecar
`<destination.db>.manifest.json` (sha256, byte size, UTC time, source path).
`verify` runs integrity_check and, if present, checks the manifest hash.
`restore` verifies first and refuses to overwrite unless --force.
`drill` backs up the source into a temporary directory, verifies it, restores it
to a second temporary file, and compares the backup and restored database on
schema, row counts, a content digest of every table, and foreign-key checks. It
never logs row contents and never changes the source.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import sqlite3
import struct
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path


def _sha256(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def integrity_ok(path: Path) -> bool:
    """True when SQLite reports 'ok' for the whole file."""
    con = sqlite3.connect(f"file:{path}?mode=ro", uri=True)
    try:
        row = con.execute("PRAGMA integrity_check").fetchone()
        return bool(row and row[0] == "ok")
    finally:
        con.close()


def _quote_identifier(name: str) -> str:
    """Quote a table name from sqlite_master for a metadata query."""
    return '"' + name.replace('"', '""') + '"'


def _logical_snapshot(path: Path) -> dict:
    """Return schema, row counts and order-independent row digests.

    The digest is a sum of per-row SHA-256 values. It preserves duplicate rows
    (each occurrence is added again) while avoiding an ORDER BY that would need
    a known primary key. No row contents are returned or logged.
    """
    con = sqlite3.connect(f"file:{path}?mode=ro", uri=True)
    try:
        schema_rows = con.execute(
            "SELECT type, name, tbl_name, sql FROM sqlite_master "
            "WHERE name NOT LIKE 'sqlite_%' ORDER BY type, name"
        ).fetchall()
        schema_json = json.dumps(schema_rows, separators=(",", ":"), ensure_ascii=False)
        schema_sha = hashlib.sha256(schema_json.encode("utf-8")).hexdigest()

        tables: dict[str, dict] = {}
        for table in [row[1] for row in schema_rows if row[0] == "table"]:
            cursor = con.execute(f"SELECT * FROM {_quote_identifier(table)}")  # nosec B608 - identifier is quoted from sqlite_master
            count = 0
            total = 0
            for row in cursor:
                row_hasher = hashlib.sha256()
                for value in row:
                    if value is None:
                        row_hasher.update(b"N;")
                    elif isinstance(value, bytes):
                        row_hasher.update(b"B")
                        row_hasher.update(len(value).to_bytes(8, "big"))
                        row_hasher.update(value)
                    elif isinstance(value, str):
                        encoded = value.encode("utf-8")
                        row_hasher.update(b"S")
                        row_hasher.update(len(encoded).to_bytes(8, "big"))
                        row_hasher.update(encoded)
                    elif isinstance(value, int):
                        encoded = str(value).encode("ascii")
                        row_hasher.update(b"I")
                        row_hasher.update(len(encoded).to_bytes(8, "big"))
                        row_hasher.update(encoded)
                    elif isinstance(value, float):
                        row_hasher.update(b"F")
                        row_hasher.update(struct.pack("!d", value))
                    else:
                        raise TypeError(f"unsupported SQLite value type in {table}: {type(value).__name__}")
                total = (total + int.from_bytes(row_hasher.digest(), "big")) & ((1 << 256) - 1)
                count += 1
            tables[table] = {"rows": count, "digest": f"{total:064x}"}

        fk_violations = len(con.execute("PRAGMA foreign_key_check").fetchall())
        return {
            "schema_sha256": schema_sha,
            "tables": tables,
            "foreign_key_violations": fk_violations,
        }
    finally:
        con.close()


def backup(source: Path, destination: Path) -> dict:
    """Online, consistent copy of `source` to `destination`. No overwrite."""
    if not source.exists():
        raise FileNotFoundError(f"source database not found: {source}")
    if destination.exists():
        raise FileExistsError(f"refusing to overwrite existing backup: {destination}")
    destination.parent.mkdir(parents=True, exist_ok=True)

    src = sqlite3.connect(f"file:{source}?mode=ro", uri=True)
    try:
        dest = sqlite3.connect(destination)
        try:
            # pages=-1 copies the whole database in one step; the SQLite backup
            # API reads a consistent snapshot even from a WAL-mode source.
            src.backup(dest)
            dest.execute("PRAGMA wal_checkpoint(TRUNCATE)")  # not all URIs allow; harmless if skipped
            dest.commit()
        finally:
            dest.close()
    finally:
        src.close()

    if not integrity_ok(destination):
        destination.unlink(missing_ok=True)
        raise RuntimeError("backup failed integrity_check")

    manifest = {
        "format": "sqlite-online-backup-v1",
        "created_at": datetime.now(timezone.utc).isoformat(),
        "source": str(source),
        "backup": destination.name,
        "sha256": _sha256(destination),
        "bytes": destination.stat().st_size,
    }
    destination.with_name(destination.name + ".manifest.json").write_text(
        json.dumps(manifest, indent=2), encoding="utf-8"
    )
    return manifest


def verify(backup_path: Path) -> tuple[bool, str]:
    if not backup_path.exists():
        return False, "backup not found"
    try:
        if not integrity_ok(backup_path):
            return False, "integrity_check failed"
    except sqlite3.DatabaseError as exc:
        return False, f"not a readable SQLite database: {exc}"
    manifest_path = backup_path.with_name(backup_path.name + ".manifest.json")
    if manifest_path.exists():
        try:
            manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            return False, "manifest is not valid JSON"
        if manifest.get("sha256") != _sha256(backup_path):
            return False, "sha256 does not match the manifest (file changed after backup)"
    return True, "ok"


def restore(backup_path: Path, destination: Path, force: bool = False) -> None:
    ok, reason = verify(backup_path)
    if not ok:
        raise RuntimeError(f"refusing to restore: {reason}")
    if destination.exists() and not force:
        raise FileExistsError(f"refusing to overwrite existing database: {destination} (use --force)")
    if destination.exists() and force:
        # Remove the old database AND its WAL sidecars: leaving a stale -wal
        # beside a replaced file can make SQLite replay the wrong log.
        for suffix in ("", "-wal", "-shm"):
            Path(str(destination) + suffix).unlink(missing_ok=True)
    destination.parent.mkdir(parents=True, exist_ok=True)
    src = sqlite3.connect(f"file:{backup_path}?mode=ro", uri=True)
    try:
        dest = sqlite3.connect(destination)
        try:
            src.backup(dest)
            dest.commit()
        finally:
            dest.close()
    finally:
        src.close()
    if not integrity_ok(destination):
        raise RuntimeError("restored database failed integrity_check")


def drill(source: Path) -> dict:
    """Back up, verify and restore `source` into throwaway files and compare."""
    if not source.exists():
        raise FileNotFoundError(f"source database not found: {source}")
    with tempfile.TemporaryDirectory(prefix="medisaathi-restore-drill-") as work_dir:
        work = Path(work_dir)
        backup_path = work / "backup.db"
        restored_path = work / "restored.db"
        manifest = backup(source, backup_path)
        backup_ok, backup_reason = verify(backup_path)
        restore(backup_path, restored_path)
        restored_ok = integrity_ok(restored_path)
        backup_snapshot = _logical_snapshot(backup_path)
        restored_snapshot = _logical_snapshot(restored_path)

        checks = {
            "backup_integrity": backup_ok,
            "restore_integrity": restored_ok,
            "schema_equal": backup_snapshot["schema_sha256"] == restored_snapshot["schema_sha256"],
            "row_counts_equal": {
                table: row["rows"] for table, row in backup_snapshot["tables"].items()
            }
            == {
                table: row["rows"] for table, row in restored_snapshot["tables"].items()
            },
            "data_equal": backup_snapshot["tables"] == restored_snapshot["tables"],
            "foreign_key_check_clean": (
                backup_snapshot["foreign_key_violations"] == 0
                and restored_snapshot["foreign_key_violations"] == 0
            ),
        }
        report = {
            "format": "sqlite-restore-drill-v1",
            "created_at": datetime.now(timezone.utc).isoformat(),
            "source": str(source),
            "backup": manifest,
            "checks": checks,
            "verify_reason": backup_reason,
            "schema_sha256": {
                "backup": backup_snapshot["schema_sha256"],
                "restored": restored_snapshot["schema_sha256"],
            },
            "foreign_key_violations": {
                "backup": backup_snapshot["foreign_key_violations"],
                "restored": restored_snapshot["foreign_key_violations"],
            },
            "tables": {
                "backup": backup_snapshot["tables"],
                "restored": restored_snapshot["tables"],
            },
            "ok": all(checks.values()),
        }
    return report


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    sub = ap.add_subparsers(dest="cmd", required=True)

    b = sub.add_parser("backup")
    b.add_argument("source", type=Path)
    b.add_argument("destination", type=Path)

    v = sub.add_parser("verify")
    v.add_argument("backup", type=Path)

    r = sub.add_parser("restore")
    r.add_argument("backup", type=Path)
    r.add_argument("destination", type=Path)
    r.add_argument("--force", action="store_true")

    d = sub.add_parser("drill")
    d.add_argument("source", type=Path)
    d.add_argument("--report", type=Path)

    args = ap.parse_args(argv)
    try:
        if args.cmd == "backup":
            m = backup(args.source, args.destination)
            print(f"backup ok: {args.destination} ({m['bytes']} bytes, sha256 {m['sha256'][:16]}…)")
        elif args.cmd == "verify":
            ok, reason = verify(args.backup)
            print(f"verify {'ok' if ok else 'FAILED'}: {reason}")
            return 0 if ok else 1
        elif args.cmd == "restore":
            restore(args.backup, args.destination, force=args.force)
            print(f"restore ok: {args.destination}")
        elif args.cmd == "drill":
            report = drill(args.source)
            if args.report:
                if args.report.exists():
                    raise FileExistsError(f"refusing to overwrite existing drill report: {args.report}")
                args.report.parent.mkdir(parents=True, exist_ok=True)
                args.report.write_text(json.dumps(report, indent=2), encoding="utf-8")
            print(
                f"restore drill {'ok' if report['ok'] else 'FAILED'}: "
                f"schema={'ok' if report['checks']['schema_equal'] else 'DIFF'}, "
                f"rows={'ok' if report['checks']['row_counts_equal'] else 'DIFF'}, "
                f"data={'ok' if report['checks']['data_equal'] else 'DIFF'}, "
                f"foreign-key violations backup={report['foreign_key_violations']['backup']} "
                f"restored={report['foreign_key_violations']['restored']}"
            )
            return 0 if report["ok"] else 1
    except (FileNotFoundError, FileExistsError, RuntimeError, sqlite3.DatabaseError) as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
