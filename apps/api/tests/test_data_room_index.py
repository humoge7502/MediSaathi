"""Tests for the investor data-room index gate (tools/check_data_room_index.py, P10-4).

The index at docs/fundraising/DATA_ROOM_INDEX.md is hand-written; the gate
recomputes its truth from the tree (every backticked location exists, no-path
rows say ABSENT, the completeness summary equals a recount of its rows).

Negative-first, like the other derived-truth gates: each test mutates the real
document text and asserts the gate names the defect. Nothing here asserts that
the company is investable — the data room is closed and the corporate absences
in the index are facts, not defects the gate can fix.
"""
from __future__ import annotations

import importlib.util
import sys
from pathlib import Path

import pytest

REPO = Path(__file__).resolve().parents[3]
INDEX_PATH = REPO / "docs" / "fundraising" / "DATA_ROOM_INDEX.md"


def _load(name: str, path: Path):
    if name in sys.modules:
        return sys.modules[name]
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    sys.modules[name] = mod
    assert spec.loader is not None
    spec.loader.exec_module(mod)
    return mod


@pytest.fixture(scope="module")
def gate():
    return _load("check_data_room_index", REPO / "tools" / "check_data_room_index.py")


@pytest.fixture()
def text() -> str:
    return INDEX_PATH.read_text(encoding="utf-8")


def test_the_repository_index_passes_the_gate(gate, text):
    assert gate.check_text(text) == []
    d = gate.derive()
    assert d["total"]["present"] + d["total"]["absent"] == sum(
        c["present"] + c["absent"] for c in d["categories"]
    )
    assert len(d["categories"]) == 7


def test_summary_matches_the_recount(gate, text):
    parsed = gate.parse(text)
    counts = gate.recount(parsed)
    for stated, actual in zip(parsed["summary"], counts, strict=False):
        assert (stated["present"], stated["absent"], stated["pct"]) == (
            actual["present"],
            actual["absent"],
            actual["pct"],
        ), actual["name"]


def test_a_missing_location_path_is_named(gate, text):
    mutated = text.replace(
        "`docs/company/HIRING_PLAN.md`", "`docs/company/NO_SUCH_DOCUMENT.md`", 1
    )
    errors = gate.check_text(mutated)
    assert any("does not exist" in e and "NO_SUCH_DOCUMENT" in e for e in errors), errors


def test_a_no_path_row_must_say_absent(gate, text):
    mutated = text.replace(
        "| Certificate of incorporation | — | **ABSENT** — company not incorporated |",
        "| Certificate of incorporation | — | pending |",
        1,
    )
    errors = gate.check_text(mutated)
    assert any("does not say ABSENT" in e for e in errors), errors


def test_a_path_row_must_not_say_absent(gate, text):
    mutated = text.replace(
        "| Open-source licence inventory | `LICENSE`, `NOTICE` | `LICENSE` present (MIT); `NOTICE` present (source attributions) |",
        "| Open-source licence inventory | `LICENSE`, `NOTICE` | `LICENSE` present (MIT); `NOTICE` absent |",
        1,
    )
    errors = gate.check_text(mutated)
    assert any("says ABSENT but the row lists a location" in e for e in errors), errors


def test_a_summary_mismatch_is_named(gate, text):
    mutated = text.replace("| Corporate | 2 | 7 | 22% |", "| Corporate | 2 | 8 | 20% |", 1)
    errors = gate.check_text(mutated)
    assert any("Corporate" in e and "recount" in e for e in errors), errors


def test_has_location_accepts_repository_and_backticked_paths(gate):
    assert gate.has_location("Repository") is True
    assert gate.has_location("`LICENSE`") is True
    assert gate.has_location("—") is False
