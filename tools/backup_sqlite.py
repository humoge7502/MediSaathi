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
* It is not a restore *drill* of production data — the tests use synthetic rows.
* It never logs row contents.

USAGE
-----
    python tools/backup_sqlite.py backup  <source.db> <destination.db>
    python tools/backup_sqlite.py verify  <backup.db>
    python tools/backup_sqlite.py restore <backup.db> <destination.db> [--force]

`backup` refuses to overwrite an existing destination. It writes a sidecar
`<destination.db>.manifest.json` (sha256, byte size, UTC time, source path).
`verify` runs integrity_check and, if present, checks the manifest hash.
`restore` verifies first and refuses to overwrite unless --force.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import sqlite3
import sys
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
    except (FileNotFoundError, FileExistsError, RuntimeError) as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
