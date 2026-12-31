#!/usr/bin/env python3
"""Derive the commingled-strata register (tracker P1-10) and gate it.

Two shipped clinical tables mix rows from different upstreams behind one
provenance column:

* ``data/brands.csv``      -> ``source``  (Jan Aushadhi / PMBJP catalogue family
                                           vs Indian-market / MediSaathi rows)
* ``data/reference/salad_confusables.csv`` -> ``type`` (FDA/ISMP-derived vs
                                           repo-derived pairs)

This script does NOT decide any licence question. It records, from the files
themselves, which rows carry which provenance label so a future commercial
build can filter a stratum out without a rebuild, and so the docs cannot claim
a split that the bytes do not support. Every count is recomputed from the
shipped files; ``--check`` fails when the committed register drifts from them or
when any row carries an unrecognised provenance value.

Usage:
    python tools/build_strata_register.py            # write data/strata_register.json
    python tools/build_strata_register.py --check    # verify the committed register
    python tools/build_strata_register.py --json     # print the derived register
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REGISTER_PATH = ROOT / "data" / "strata_register.json"
BRANDS_PATH = ROOT / "data" / "brands.csv"
SALAD_PATH = ROOT / "data" / "reference" / "salad_confusables.csv"

SCHEMA = "medisaathi.strata_register.v1"

#: Stratum ids in each dataset, in a fixed order. ``unclassified`` must be 0.
BRAND_STRATA = ("jan_aushadhi_family", "indian_market_brand", "medisaathi_curated", "unclassified")
SALAD_STRATA = ("ismp_derived", "repo_derived", "unclassified")

JAN_AUSHADHI_MARKERS = ("jan aushadhi", "pmbjp")
SALAD_ISMP_TYPES = frozenset({"fda_ismp_curated", "generic_level"})
SALAD_REPO_TYPES = frozenset({"edit_distance", "in_formulary"})


def classify_brand_source(source: str) -> str:
    """Map a ``brands.csv`` ``source`` value to a stratum id."""
    s = (source or "").strip()
    low = s.lower()
    if any(m in low for m in JAN_AUSHADHI_MARKERS):
        return "jan_aushadhi_family"
    if s == "Indian market brand (MRP approx)":
        return "indian_market_brand"
    if s == "MediSaathi curated":
        return "medisaathi_curated"
    return "unclassified"


def classify_salad_type(value: str) -> str:
    """Map a ``salad_confusables.csv`` ``type`` value to a stratum id."""
    v = (value or "").strip()
    if v in SALAD_ISMP_TYPES:
        return "ismp_derived"
    if v in SALAD_REPO_TYPES:
        return "repo_derived"
    return "unclassified"


def _rows(path: Path) -> list[dict[str, str]]:
    with path.open(newline="", encoding="utf-8-sig") as fh:
        return list(csv.DictReader(fh))


def _sha256(path: Path) -> str:
    """sha256 of the file's canonical LF form (same law as ml/manifest.py).

    Hashing raw working-tree bytes made a hash depend on the platform's line
    endings; git stores LF blobs, so Windows CRLF checkouts would record a hash
    POSIX CI can never reproduce. Normalise CRLF -> LF before hashing.
    """
    data = path.read_bytes().replace(b"\r\n", b"\n")
    return hashlib.sha256(data).hexdigest()


def _strata(rows: list[dict[str, str]], column: str, order: tuple[str, ...], classify) -> list[dict]:
    buckets: dict[str, list[str]] = {name: [] for name in order}
    for row in rows:
        value = row.get(column, "")
        buckets[classify(value)].append(value)
    rules = {
        "jan_aushadhi_family": "source contains 'Jan Aushadhi' or 'PMBJP'",
        "indian_market_brand": "source == 'Indian market brand (MRP approx)'",
        "medisaathi_curated": "source == 'MediSaathi curated'",
        "ismp_derived": "type in {fda_ismp_curated, generic_level}",
        "repo_derived": "type in {edit_distance, in_formulary}",
        "unclassified": "any other provenance value (must be 0)",
    }
    out = []
    for name in order:
        values = buckets[name]
        out.append(
            {
                "id": name,
                "rows": len(values),
                "rule": rules[name],
                "distinct_values": len({v.strip() for v in values}),
            }
        )
    return out


def derive() -> dict:
    """Recompute the whole register from the shipped files."""
    brands = _rows(BRANDS_PATH)
    salad = _rows(SALAD_PATH)
    return {
        "schema": SCHEMA,
        "note": (
            "Derived from the provenance columns of the shipped files (engineering "
            "classification only). Licence decisions stay in docs/DATA_LICENSING_MATRIX.md "
            "and docs/HUMAN_REQUIRED_DECISIONS.md (HRD-01, HRD-08)."
        ),
        "datasets": {
            "brands": {
                "path": "data/brands.csv",
                "rows": len(brands),
                "sha256": _sha256(BRANDS_PATH),
                "provenance_column": "source",
                "strata": _strata(brands, "source", BRAND_STRATA, classify_brand_source),
            },
            "salad_confusables": {
                "path": "data/reference/salad_confusables.csv",
                "rows": len(salad),
                "sha256": _sha256(SALAD_PATH),
                "provenance_column": "type",
                "strata": _strata(salad, "type", SALAD_STRATA, classify_salad_type),
            },
        },
    }


def compare(committed: dict, fresh: dict) -> list[str]:
    """Return a list of human-readable differences; empty means identical."""
    errors: list[str] = []
    if committed.get("schema") != fresh.get("schema"):
        errors.append(f"schema mismatch: {committed.get('schema')!r} != {fresh.get('schema')!r}")
    c_ds = committed.get("datasets", {})
    f_ds = fresh.get("datasets", {})
    if set(c_ds) != set(f_ds):
        errors.append(f"dataset set mismatch: {sorted(c_ds)} != {sorted(f_ds)}")
    for name in sorted(set(c_ds) & set(f_ds)):
        c, f = c_ds[name], f_ds[name]
        for key in ("path", "rows", "sha256", "provenance_column"):
            if c.get(key) != f.get(key):
                errors.append(f"{name}.{key}: register {c.get(key)!r} != derived {f.get(key)!r}")
        if c.get("strata") != f.get("strata"):
            errors.append(f"{name}.strata: register != derived")
    return errors


def check(register_path: Path = REGISTER_PATH) -> list[str]:
    """Structural validation of a register dict plus comparison with the files."""
    errors: list[str] = []
    if not register_path.exists():
        return [f"strata register missing at {register_path}"]
    try:
        committed = json.loads(register_path.read_text(encoding="utf-8"))
    except Exception as exc:  # noqa: BLE001 - a broken register must fail closed
        return [f"strata register unreadable: {exc}"]
    fresh = derive()
    errors.extend(compare(committed, fresh))
    for name, ds in fresh["datasets"].items():
        strata = ds["strata"]
        total = sum(s["rows"] for s in strata)
        if total != ds["rows"]:
            errors.append(f"{name}: strata sum {total} != rows {ds['rows']}")
        unclassified = next((s for s in strata if s["id"] == "unclassified"), None)
        if unclassified is None or unclassified["rows"] != 0:
            errors.append(
                f"{name}: {unclassified['rows'] if unclassified else 'missing'} unclassified row(s) — "
                "unknown provenance value"
            )
    return errors


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--check", action="store_true", help="verify the committed register against the files")
    ap.add_argument("--json", action="store_true", help="print the derived register and exit")
    args = ap.parse_args(argv)

    if args.json:
        print(json.dumps(derive(), indent=2, ensure_ascii=False))
        return 0
    if args.check:
        errors = check()
        if errors:
            for e in errors:
                print(f"ERROR: {e}", file=sys.stderr)
            return 1
        reg = json.loads(REGISTER_PATH.read_text(encoding="utf-8"))
        ds = reg["datasets"]
        summary = ", ".join(f"{k} {v['rows']}" for k, v in ds.items())
        print(f"strata register OK: {len(ds)} datasets ({summary})")
        return 0

    fresh = derive()
    REGISTER_PATH.write_text(json.dumps(fresh, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    for name, ds in fresh["datasets"].items():
        parts = ", ".join(f"{s['id']}={s['rows']}" for s in ds["strata"])
        print(f"{name}: {ds['rows']} rows — {parts}")
    print(f"wrote {REGISTER_PATH.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
