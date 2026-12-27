"""The source manifest must cite files that exist, and counts that those files hold.

WHY THIS FILE EXISTS: `data/sources.json` is the record every downstream document
quotes when it says where a number came from — CONTRIBUTING.md tells contributors
to bump it, BLUEPRINT.md calls it the dataset discipline, and the patent evidence
binder hashes it. On 2026-12-24 an audit found it had drifted from the repository
in five places at once:

  * `aware` cited `who_aware_classification.csv` holding "67 antibiotics". No such
    file has ever existed in this tree; the classification is an `aware_class`
    column on `data/brands.csv` spanning 583 molecules.
  * `interactions` said 9,673 pairs; the file holds 9,660.
  * `contraindications` said 1,272 rules; the file holds 1,267.
  * `dose_caps` said 306 molecules; the table holds 305.
  * `adherence` said 8 structured studies; the file holds 6.

None of those could fail a build, because nothing compared the record to the
bytes. The pattern is the same one `test_dataset_manifest.py` documents for
`data/manifest.json`: a number recorded once, believed afterwards.

Two things make this test different from a parse check. First, every count is
read from the file the entry names, so the assertion is about the repository and
not about a second copy of the numbers. Second, the phantom-path defect is
reproduced below as its own case — a test that only confirms agreement between a
record and itself cannot tell a correction from a vacuous pass.

Run: python -m pytest apps/api/tests/test_sources_manifest.py -q
"""
from __future__ import annotations

import csv
import json
import os
import sys

import pytest

HERE = os.path.abspath(os.path.dirname(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
sys.path.insert(0, ROOT)
sys.path.insert(0, os.path.join(ROOT, "apps", "api"))
sys.path.insert(0, os.path.join(ROOT, "packages", "contracts"))

MANIFEST = os.path.join(ROOT, "data", "sources.json")


def _load() -> dict:
    with open(MANIFEST, encoding="utf-8") as f:
        return json.load(f)


def _sources() -> dict:
    return _load()["sources"]


def _csv_rows(rel: str) -> int:
    """Data rows in a CSV, header excluded, trailing blank lines ignored."""
    path = os.path.join(ROOT, *rel.split("/"))
    with open(path, newline="", encoding="utf-8", errors="replace") as f:
        rows = [r for r in csv.reader(f)]
    while rows and not any(c.strip() for c in rows[-1]):
        rows.pop()
    return len(rows) - 1


def _jsonl_rows(rel: str) -> int:
    path = os.path.join(ROOT, *rel.split("/"))
    with open(path, encoding="utf-8", errors="replace") as f:
        return sum(1 for line in f if line.strip())


def _distinct(rel: str, column: str, split_on: str | None = None) -> int:
    path = os.path.join(ROOT, *rel.split("/"))
    with open(path, newline="", encoding="utf-8", errors="replace") as f:
        values: set[str] = set()
        for row in csv.DictReader(f):
            cell = (row.get(column) or "").strip()
            if not cell:
                continue
            if split_on:
                for part in cell.split(split_on):
                    if part.strip():
                        values.add(part.strip())
            else:
                values.add(cell)
    return len(values)


def _aware_distribution() -> dict[str, int]:
    path = os.path.join(ROOT, "data", "brands.csv")
    counts: dict[str, int] = {}
    with open(path, newline="", encoding="utf-8", errors="replace") as f:
        for row in csv.DictReader(f):
            cls = (row.get("aware_class") or "").strip()
            if cls:
                counts[cls] = counts.get(cls, 0) + 1
    return counts


def _eval_cases() -> int:
    path = os.path.join(ROOT, "apps", "web", "src", "lib", "ai", "evals.ts")
    with open(path, encoding="utf-8") as f:
        body = f.read()
    return body.count('id: "')


def _knowledge_chunks() -> int:
    """Chunks in the `KNOWLEDGE` array, curated and pack together.

    The 2,395 total is 30 curated entries kept verbatim in this file plus 2,365
    pack chunks loaded from the jsonl. Counting only the jsonl undercounts by the
    curated 30 — which is what an earlier draft of this measurer did, and which
    the parameterised test caught.
    """
    path = os.path.join(ROOT, "apps", "web", "src", "lib", "ai", "knowledge.ts")
    with open(path, encoding="utf-8") as f:
        src = f.read()
    start = src.index("export const KNOWLEDGE")
    # The declaration reads `export const KNOWLEDGE: KnowledgeChunk[] = [`. Taking
    # the first "[" after the name lands inside the type annotation and the walk
    # closes on its matching "]" immediately, yielding an empty slice and a count
    # of zero. Anchor on the assignment instead, so the bracket found is the
    # array literal's own.
    assigns_at = src.index("=", start)
    open_at = src.index("[", assigns_at)
    depth = 0
    for i in range(open_at, len(src)):
        if src[i] == "[":
            depth += 1
        elif src[i] == "]":
            depth -= 1
            if depth == 0:
                return src[open_at:i].count("id: ")
    raise AssertionError("KNOWLEDGE array is not terminated")


def _qt_in_plane() -> int:
    from app.safety.engine import MOLECULE_GROUPS
    return len(MOLECULE_GROUPS["qt_prolonging"])


#: source key -> a callable that reads the number from the repository.
#: Every entry carrying a non-null `count` must appear here; the test below
#: fails on an unmeasured entry so a future dataset cannot slip in unpinned.
MEASURERS = {
    "brands": lambda: _csv_rows("data/brands.csv"),
    "interactions": lambda: _csv_rows("data/interactions.csv"),
    "contraindications": lambda: _csv_rows("data/contraindications.csv"),
    "dose_caps": lambda: _csv_rows("data/reference/dose_caps.csv"),
    "aware": lambda: sum(_aware_distribution().values()),
    "qt": _qt_in_plane,
    "rxnorm": lambda: _csv_rows("data/reference/rxnorm_molecule_map.csv"),
    "faers": lambda: _csv_rows("data/reference/faers_pvpi_signals.csv"),
    "salad": lambda: _csv_rows("data/reference/salad_confusables.csv"),
    "fixtures": lambda: len(os.listdir(os.path.join(ROOT, "apps", "api", "app", "data", "fixtures"))),
    "copilot_evals": _eval_cases,
    "copilot_kb": _knowledge_chunks,
    "adherence": lambda: len(json.load(open(os.path.join(ROOT, "research", "adherence.json"), encoding="utf-8"))),
    "longitudinal": lambda: _jsonl_rows("data/longitudinal/refill_timelines.jsonl"),
    "speech_bench": lambda: _csv_rows("data/speech_bench/en_ta_hi_slot_sentences.csv"),
}


# ------------------------------------------------------------------ shape

def test_every_cited_path_exists() -> None:
    """The defect that started this file: `aware` pointed at a CSV that never
    existed, and nothing noticed because the string was only ever read by humans.

    A path may carry a `#fragment` naming a column or a symbol inside the file;
    only the part before the `#` is a path and only that is checked here.
    """
    missing = []
    for name, entry in _sources().items():
        for raw in entry.get("files", []):
            rel = raw.split("#", 1)[0]
            if not os.path.exists(os.path.join(ROOT, *rel.split("/"))):
                missing.append(f"{name}: {raw}")
    assert not missing, (
        "data/sources.json cites paths that do not exist in the repository:\n  "
        + "\n  ".join(missing))


def test_a_fabricated_entry_would_be_caught(tmp_path, monkeypatch) -> None:
    """Reproduce the defect rather than assume the check works.

    A manifest edited to cite `data/does_not_exist.csv` must be reported, so this
    test rewrites the record into a temporary copy and re-runs the same scan. If
    the scan ever stops seeing a phantom path, this case fails and the passing
    case above stops meaning anything.
    """
    tmp = tmp_path / "sources.json"
    payload = _load()
    payload["sources"]["phantom"] = {
        "summary": "a dataset nobody ever built",
        "files": ["data/does_not_exist.csv"],
        "count": 67,
        "unit": "antibiotics",
    }
    tmp.write_text(json.dumps(payload), encoding="utf-8")

    with open(tmp, encoding="utf-8") as f:
        reloaded = json.load(f)
    missing = [
        f"{name}: {raw}"
        for name, entry in reloaded["sources"].items()
        for raw in entry.get("files", [])
        if not os.path.exists(os.path.join(ROOT, *raw.split("#", 1)[0].split("/")))
    ]
    assert any("does_not_exist.csv" in m for m in missing), (
        "the existence scan no longer detects a phantom path, so the check on the "
        "real manifest proves nothing")


# ------------------------------------------------------------- the counts

@pytest.mark.parametrize("name", sorted(MEASURERS))
def test_recorded_count_matches_the_file(name: str) -> None:
    """Each entry's `count` is what the repository actually holds today."""
    entry = _sources()[name]
    assert entry.get("count") == MEASURERS[name](), (
        f"data/sources.json records {entry.get('count')} {entry.get('unit')} for "
        f"'{name}', but the file holds {MEASURERS[name]()}. Either the dataset "
        "moved and the record was not updated, or the record was never right.")


def test_every_counted_entry_is_measured() -> None:
    """A new dataset added to the manifest must come with a measurement.

    Without this, an entry could be added and never compared to its file — which
    is exactly how the `aware` entry survived with a fabricated path and count.
    """
    unmeasured = [
        name for name, entry in _sources().items()
        if entry.get("count") is not None and name not in MEASURERS
    ]
    assert not unmeasured, (
        "these manifest entries carry a count but no measurer, so nothing checks "
        f"them: {unmeasured}. Add them to MEASURERS.")


def test_the_aware_entry_reads_the_brand_column() -> None:
    """Pins the specific correction. AWaRe is a per-brand column, not a standalone
    table, so the entry must name `data/brands.csv#aware_class` and must not
    reappear as a file of its own."""
    entry = _sources()["aware"]
    assert entry["files"] == ["data/brands.csv#aware_class"], (
        "the aware entry no longer points at the brand column; if AWaRe was moved "
        "to its own file, update this test deliberately rather than by drift")
    assert not os.path.exists(os.path.join(ROOT, "data", "who_aware_classification.csv")), (
        "a standalone who_aware_classification.csv now exists; the manifest and "
        "this test both need revisiting")
    assert entry["count"] == sum(_aware_distribution().values())
    assert _aware_distribution() == entry["distribution"], (
        "the recorded AWaRe band distribution no longer matches data/brands.csv")


def test_contraindication_dimensions_match() -> None:
    """The condition-code count drives how much of the rule table a declared
    context can reach, so it is recorded and checked separately from the rows."""
    entry = _sources()["contraindications"]
    assert entry["condition_codes"] == _distinct(
        "data/contraindications.csv", "condition_code")


def test_brand_molecule_counts_match() -> None:
    """Two legitimate units: molecules as written (combination rows joined with
    '+') and molecules after splitting those rows into components."""
    entry = _sources()["brands"]
    assert entry["molecules"] == _distinct("data/brands.csv", "molecule")
    assert entry["note"].startswith(
        f"{_distinct('data/brands.csv', 'molecule', split_on='+')} distinct molecules")
    with open(os.path.join(ROOT, "data", "brands.csv"), newline="", encoding="utf-8") as f:
        combos = sum(1 for r in csv.DictReader(f) if "+" in (r.get("molecule") or ""))
    assert entry["combination_rows"] == combos


def test_dose_caps_agree_across_both_tiers() -> None:
    """The manifest calls the CSV the table of record and names the generated
    TypeScript beside it. If the two ever disagree, the manifest is describing a
    parity that does not hold."""
    entry = _sources()["dose_caps"]
    assert "data/reference/dose_caps.csv" in entry["files"]
    assert "apps/web/src/lib/safety/dose-caps.generated.ts" in entry["files"]
    from app.safety.dosing import CAP_TABLE_HASH, DAILY_CAPS_MG
    assert len(DAILY_CAPS_MG) == entry["count"]
    ts_path = os.path.join(ROOT, "apps", "web", "src", "lib", "safety",
                           "dose-caps.generated.ts")
    with open(ts_path, encoding="utf-8") as f:
        generated = f.read()
    assert f'DOSE_CAPS_TABLE_HASH = "{CAP_TABLE_HASH}"' in generated, (
        "the generated TypeScript cap table is stale against the Python tier")


def test_the_qt_entry_matches_the_live_engine() -> None:
    """The stack rule fires from `MOLECULE_GROUPS`, so the recorded count is
    checked against the imported tuple rather than a copy of the list."""
    entry = _sources()["qt"]
    assert entry["count"] == _qt_in_plane()
    assert entry["reference_rows"] == _csv_rows("data/reference/qt_prolonging.csv")


# -------------------------------------------------------------- licensing

def test_the_licence_boundary_names_the_noncommercial_sources() -> None:
    """A blanket redistribution claim over data that carries NonCommercial terms
    is the one error here with commercial consequences, so the manifest must say
    which sources block a revenue-generating deployment."""
    boundary = _load()["licence_boundary"]
    for token in ("DDInter", "AWaRe", "NonCommercial"):
        assert token in boundary, f"licence_boundary does not mention {token}"


def test_each_entry_records_licence_and_provenance() -> None:
    """A source without a licence and a retrieval date cannot be audited later."""
    for name, entry in _sources().items():
        for field in ("upstream", "licence", "retrieved", "redistribution"):
            assert entry.get(field), f"'{name}' has no {field}"


def test_redistribution_values_are_a_closed_set() -> None:
    """Free-text here would let a typo read as permission."""
    allowed = {"permitted", "permitted-with-registration", "permitted-with-attribution",
               "mixed", "noncommercial-only", "requires-licence", "unverified"}
    bad = {name: e.get("redistribution") for name, e in _sources().items()
           if e.get("redistribution") not in allowed}
    assert not bad, f"unrecognised redistribution values: {bad}"


def test_licence_urls_are_present_where_a_licence_is_named() -> None:
    """An entry that names a licence must say where to read it, or the claim is
    unverifiable by the person relying on it."""
    for name, entry in _sources().items():
        if any(k in entry["licence"] for k in ("CC BY", "UMLS", "CredibleMeds")):
            assert entry.get("licence_url", "").startswith("http"), (
                f"'{name}' names a licence but gives no URL")


# ------------------------------------------------------- repository files

def test_notice_exists_and_attributes_the_noncommercial_sources() -> None:
    path = os.path.join(ROOT, "NOTICE")
    assert os.path.exists(path), "NOTICE is missing; the licences above require attribution"
    with open(path, encoding="utf-8") as f:
        text = f.read()
    for token in ("DDInter", "AWaRe", "CredibleMeds", "NonCommercial",
                  "MedlinePlus", "RxNorm", "No patient data"):
        assert token in text, f"NOTICE does not cover {token}"


def test_license_does_not_claim_the_data_is_cc_by() -> None:
    """The previous tail said "files under data/ are licensed CC-BY 4.0" over a
    corpus embedding CC BY-NC-SA material. That grant was never the project's to
    make, and its removal is the reason this test exists.

    Resolved with master's PR #2 (license-detection fix): the data notice was
    moved out of LICENSE into NOTICE so the MIT text is machine-detectable. The
    NonCommercial warning therefore lives in NOTICE (and data/sources.json), not
    in LICENSE; this test checks the warning is not lost, wherever it lives.
    """
    with open(os.path.join(ROOT, "LICENSE"), encoding="utf-8") as f:
        text = f.read()
    # Match the grant as it was actually written, not the bare phrase: the
    # retraction sentence quotes the old wording to explain what was removed, and
    # a plain substring test would fire on that explanation. The defective line
    # carried "Citation required" and a trailing dash; the quotation does not.
    assert "files under data/ are licensed CC-BY 4.0. Citation required" not in text, (
        "LICENSE still asserts a blanket CC-BY grant over data/")
    # The NonCommercial warning must survive the move out of LICENSE (PR #2).
    with open(os.path.join(ROOT, "NOTICE"), encoding="utf-8") as f:
        notice = f.read()
    assert "NonCommercial" in notice, (
        "NOTICE no longer warns that part of data/ is NonCommercial")
    assert "data/sources.json" in notice, "NOTICE does not point at the attribution record"
