#!/usr/bin/env python3
"""Gate the investor data-room index (tracker P10-4).

``docs/fundraising/DATA_ROOM_INDEX.md`` is a hand-written due-diligence index:
per row a document name, a repository ``Location`` (backticked paths or an
em dash) and a status, followed by a completeness summary table. Hand-written
indexes rot — this gate recomputes the truth from the document and the tree:

* every backticked path in a ``Location`` cell must exist in the repository;
* a row with no path must be an em dash whose status says **ABSENT**;
* the completeness summary (per category and total) must equal a recount of
  the rows above it (present = a path is listed; absent = no path).

It does NOT judge whether the documents are any good, and it does not open a
data room — absence of corporate existence is a fact about the company, not a
defect this gate can fix.

Usage:
    python tools/check_data_room_index.py          # check, exit 1 on any error
    python tools/check_data_room_index.py --json   # print the derived recount
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
INDEX_PATH = ROOT / "docs" / "fundraising" / "DATA_ROOM_INDEX.md"

BACKTICK_RE = re.compile(r"`([^`]+)`")
SECTION_RE = re.compile(r"^##\s+(\d+)\.\s+(.+?)\s*$")
CONTENT_SECTIONS = {"1", "2", "3", "4", "5", "6", "7"}
SUMMARY_SECTION = "8."


def has_location(location: str) -> bool:
    """A row names a location when it backticks a path or says Repository."""
    return bool(BACKTICK_RE.search(location)) or location.strip().lower() == "repository"


def parse(text: str) -> dict:
    """Parse the index into sections (row lists) and the summary table."""
    sections: list[dict] = []
    summary: list[dict] = []
    total: dict | None = None
    current: dict | None = None

    for line in text.splitlines():
        m = SECTION_RE.match(line)
        if m:
            number, name = m.group(1), m.group(2)
            if number == "8":
                current = {"number": "8", "name": name, "summary": True}
            elif number in CONTENT_SECTIONS:
                current = {"number": number, "name": name, "rows": []}
                sections.append(current)
            else:
                current = None
            continue
        if not line.startswith("|"):
            continue
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        if not cells or set("".join(cells)) <= set("-: "):
            continue  # separator row
        if current is None:
            continue
        if current.get("summary"):
            if cells[0].startswith("Category") or len(cells) != 4:
                continue
            name = cells[0].replace("*", "").strip()
            try:
                present = int(cells[1].replace("*", "").strip())
                absent = int(cells[2].replace("*", "").strip())
                pct_raw = cells[3].replace("*", "").strip().rstrip("%")
                pct = int(pct_raw)
            except ValueError:
                continue
            entry = {"name": name, "present": present, "absent": absent, "pct": pct}
            if name.lower() == "total":
                total = entry
            else:
                summary.append(entry)
        else:
            if cells[0] == "Document" or len(cells) != 3:
                continue
            current["rows"].append({"document": cells[0], "location": cells[1], "status": cells[2]})
    return {"sections": sections, "summary": summary, "total": total}


def recount(parsed: dict) -> list[dict]:
    out = []
    for sec in parsed["sections"]:
        present = sum(1 for r in sec["rows"] if has_location(r["location"]))
        absent = len(sec["rows"]) - present
        total = present + absent
        pct = round(100 * present / total) if total else 0
        out.append(
            {
                "number": sec["number"],
                "name": sec["name"],
                "present": present,
                "absent": absent,
                "pct": pct,
            }
        )
    return out


def check_text(text: str, exists=lambda p: (ROOT / p).exists()) -> list[str]:
    parsed = parse(text)
    errors: list[str] = []
    if not parsed["sections"]:
        return ["no numbered sections found in the data-room index"]
    if not parsed["summary"] or parsed["total"] is None:
        errors.append("completeness summary table missing")

    for sec in parsed["sections"]:
        for row in sec["rows"]:
            paths = BACKTICK_RE.findall(row["location"])
            doc = f"{sec['number']}. {sec['name']} / {row['document']}"
            if paths or row["location"].strip().lower() == "repository":
                for path in paths:
                    if not exists(path):
                        errors.append(f"{doc}: location path does not exist: {path}")
                if "ABSENT" in row["status"].upper():
                    errors.append(f"{doc}: status says ABSENT but the row lists a location path")
            else:
                if row["location"].strip() not in ("—", "-", ""):
                    errors.append(f"{doc}: location has no backticked path ({row['location']!r})")
                if "ABSENT" not in row["status"].upper():
                    errors.append(f"{doc}: row has no path but its status does not say ABSENT")

    counts = recount(parsed)
    if parsed["summary"] and len(parsed["summary"]) != len(counts):
        errors.append(
            f"summary has {len(parsed['summary'])} categories, recount has {len(counts)} sections"
        )
    for stated, actual in zip(parsed["summary"], counts, strict=False):
        if (stated["present"], stated["absent"], stated["pct"]) != (
            actual["present"],
            actual["absent"],
            actual["pct"],
        ):
            errors.append(
                f"summary row {stated['name']!r} says {stated['present']}/{stated['absent']} "
                f"({stated['pct']}%) but the rows recount {actual['present']}/{actual['absent']} "
                f"({actual['pct']}%)"
            )
    if parsed["total"] is not None:
        tp = sum(c["present"] for c in counts)
        ta = sum(c["absent"] for c in counts)
        tpct = round(100 * tp / (tp + ta)) if tp + ta else 0
        t = parsed["total"]
        if (t["present"], t["absent"], t["pct"]) != (tp, ta, tpct):
            errors.append(
                f"total row says {t['present']}/{t['absent']} ({t['pct']}%) but the rows "
                f"recount {tp}/{ta} ({tpct}%)"
            )
    return errors


def derive() -> dict:
    parsed = parse(INDEX_PATH.read_text(encoding="utf-8"))
    counts = recount(parsed)
    return {
        "path": str(INDEX_PATH.relative_to(ROOT)).replace("\\", "/"),
        "categories": counts,
        "total": {
            "present": sum(c["present"] for c in counts),
            "absent": sum(c["absent"] for c in counts),
        },
    }


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--json", action="store_true", help="print the derived recount and exit")
    args = ap.parse_args(argv)
    if args.json:
        print(json.dumps(derive(), indent=2, ensure_ascii=False))
        return 0
    if not INDEX_PATH.exists():
        print(f"ERROR: {INDEX_PATH} missing", file=sys.stderr)
        return 1
    errors = check_text(INDEX_PATH.read_text(encoding="utf-8"))
    if errors:
        for e in errors:
            print(f"ERROR: {e}", file=sys.stderr)
        return 1
    d = derive()
    print(
        f"data-room index OK: {d['total']['present']} present, {d['total']['absent']} absent "
        f"across {len(d['categories'])} categories"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
