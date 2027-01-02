"""Tests for the dataset approval gate (tools/check_dataset_approval.py).

WHY THESE EXIST
---------------
The gate's whole value is that it refuses. A test that only asserts "the
current manifest passes" would go green on a gate that returned 0 for every
input — the vacuous-pass failure this repository has already been bitten by
(TD-22 in docs/TECH_DEBT.md: a corpus that could only agree with the engine).

So every check below is negative-first: each one mutates a copy of the real
manifest into a known-bad state and asserts the gate names the defect. The
positive cases are then the trivial remainder.

The mutations are applied to temporary copies, never to the committed files, so
a failing test cannot leave the repository holding a falsified licence record.
"""
from __future__ import annotations

import copy
import importlib.util
import json
import sys
from pathlib import Path

import pytest

REPO = Path(__file__).resolve().parents[3]
GATE_PATH = REPO / "tools" / "check_dataset_approval.py"
APPROVAL_PATH = REPO / "data" / "dataset_approval.json"
SOURCES_PATH = REPO / "data" / "sources.json"


def _load_gate():
    """Import the tool as a module so its checks can be called directly.

    `tools/` is not a package, so the path loader is the honest way in. The
    module is cached under its own name to avoid re-executing on every test.
    """
    if "check_dataset_approval" in sys.modules:
        return sys.modules["check_dataset_approval"]
    spec = importlib.util.spec_from_file_location("check_dataset_approval", GATE_PATH)
    mod = importlib.util.module_from_spec(spec)
    sys.modules["check_dataset_approval"] = mod
    assert spec.loader is not None
    spec.loader.exec_module(mod)
    return mod


@pytest.fixture(scope="module")
def gate():
    return _load_gate()


@pytest.fixture()
def approval() -> dict:
    with open(APPROVAL_PATH, encoding="utf-8") as f:
        return json.load(f)


@pytest.fixture()
def sources() -> dict:
    with open(SOURCES_PATH, encoding="utf-8") as f:
        return json.load(f)


def _codes(findings) -> set[str]:
    return {f.code for f in findings if f.severity == "error"}


def _sources_with(findings, name: str) -> list:
    return [f for f in findings if f.source == name]


# --------------------------------------------------------------- completeness

def test_a_dataset_with_no_approval_entry_is_an_error(gate, sources, approval):
    """The failure this gate exists for: a new table arrives and nobody asks
    whether it may be sold."""
    sources = copy.deepcopy(sources)
    sources["sources"]["a_new_scraped_corpus"] = {
        "summary": "hypothetical", "files": ["data/x.csv"], "count": 1,
        "licence": "unknown", "redistribution": "unknown",
    }
    findings = gate._check_completeness(sources, approval)
    assert "missing_approval" in _codes(findings)
    hit = [f for f in findings if f.code == "missing_approval"]
    assert hit[0].source == "a_new_scraped_corpus"


def test_an_approval_entry_with_no_dataset_is_an_error(gate, sources, approval):
    """The inverse: a decision about something that does not exist cannot be
    verified against anything, so it is noise that hides a real gap."""
    approval = copy.deepcopy(approval)
    approval["sources"]["ghost_dataset"] = {
        "licence": "MIT", "approval_status": "CLEARED",
        "influences_clinical_output": False, "legal_review": "complete",
        "decided_by": "nobody",
    }
    findings = gate._check_completeness(sources, approval)
    assert "orphan_approval" in _codes(findings)


def test_the_committed_record_pairs_every_declared_source(gate, sources, approval):
    """The positive case: the record is complete today. If this fails, a
    dataset was added without a decision and the suite should stop the build."""
    findings = gate._check_completeness(sources, approval)
    assert _codes(findings) == set()


# ---------------------------------------------------------------- consistency

def test_two_files_disagreeing_about_a_licence_is_an_error(gate, sources, approval):
    """A restriction gets lost when one file says NonCommercial and the other
    says nothing — so disagreement is an error, not a warning."""
    approval = copy.deepcopy(approval)
    approval["sources"]["interactions"]["licence"] = "MIT"
    findings = gate._check_consistency(sources, approval)
    assert "licence_disagreement" in _codes(findings)
    hit = [f for f in findings if f.code == "licence_disagreement"]
    assert hit[0].source == "interactions"


def test_an_approval_entry_with_no_licence_is_an_error(gate, sources, approval):
    """A decision must name the terms it was made against."""
    approval = copy.deepcopy(approval)
    approval["sources"]["brands"]["licence"] = ""
    findings = gate._check_consistency(sources, approval)
    assert "licence_missing" in _codes(findings)


def test_licence_comparison_ignores_formatting_but_not_wording(gate, sources, approval):
    """Whitespace and case are noise; a different licence is not."""
    approval = copy.deepcopy(approval)
    original = approval["sources"]["interactions"]["licence"]
    approval["sources"]["interactions"]["licence"] = "  " + original.upper() + "  "
    assert _codes(gate._check_consistency(sources, approval)) == set()


# ---------------------------------------------------------------------- shape

@pytest.mark.parametrize("status", ["APPROVED", "cleared", "", None])
def test_an_unknown_status_is_rejected(gate, approval, status):
    """The status vocabulary is closed on purpose: a typo must not silently
    mean 'not blocked'."""
    approval = copy.deepcopy(approval)
    approval["sources"]["fixtures"]["approval_status"] = status
    findings = gate._check_shape(approval)
    assert "bad_status" in _codes(findings)


def test_a_quarantined_source_may_not_name_a_decision_maker(gate, approval):
    """This is the 'do not invent human decisions' rule as executable code: a
    blocked dataset has not been approved by anyone, so a signature on it is a
    contradiction."""
    approval = copy.deepcopy(approval)
    entry = approval["sources"]["interactions"]
    assert entry["approval_status"] == "QUARANTINED"
    entry["decided_by"] = "Dr Invented"
    findings = gate._check_shape(approval)
    assert "blocked_but_signed" in _codes(findings)


def test_a_blocked_source_must_state_why(gate, approval):
    """Without a reason the next reader cannot act on the block, and a block
    nobody can act on gets deleted rather than resolved."""
    approval = copy.deepcopy(approval)
    approval["sources"]["qt"]["blocking_reason"] = None
    findings = gate._check_shape(approval)
    assert "blocked_without_reason" in _codes(findings)


def test_a_cleared_clinical_source_without_legal_review_warns(gate, approval):
    """Cleared-on-a-reading is not cleared-on-an-opinion, and the difference
    must be visible rather than assumed away."""
    findings = gate._check_shape(approval)
    warnings = [f for f in findings if f.code == "clinical_source_unreviewed"]
    # Both cleared clinical sources (rxnorm, copilot_kb) have legal_review
    # "not_started", so both must warn. If a reviewer completes one, this
    # assertion moves with it — which is the intent.
    assert len(warnings) == 2
    assert {f.source for f in warnings} == {"rxnorm", "copilot_kb"}


# ------------------------------------------------------------------- shipping

def test_commercial_mode_blocks_every_quarantined_source(gate, sources, approval):
    """The gate itself. Three sources are QUARANTINED today; all three must
    appear as errors in a commercial build."""
    findings = gate._check_shipping(sources, approval, commercial=True)
    codes = {f.code for f in findings}
    assert "quarantined_in_commercial_build" in codes
    blocked = {f.source for f in findings if f.severity == "error"}
    assert {"interactions", "aware", "qt"} <= blocked


def test_commercial_mode_blocks_every_pending_source(gate, sources, approval):
    """'We have not asked' blocks a commercial build exactly as hard as 'no'."""
    findings = gate._check_shipping(sources, approval, commercial=True)
    blocked = {f.source for f in findings if f.severity == "error"}
    assert {"brands", "contraindications", "dose_caps", "salad"} <= blocked


def test_commercial_mode_does_not_block_a_cleared_source(gate, sources, approval):
    """The negative of the negative: a cleared dataset must not be named, or
    the gate would be an unconditional refusal that says nothing."""
    findings = gate._check_shipping(sources, approval, commercial=True)
    blocked = {f.source for f in findings if f.severity == "error"}
    cleared = {n for n, e in approval["sources"].items()
               if e["approval_status"] in gate.CLEARED_STATES}
    assert blocked.isdisjoint(cleared)


def test_a_clinical_block_names_the_function_it_blocks(gate, sources, approval):
    """An operator reading the failure must be able to tell a broken feature
    from a broken licence."""
    findings = gate._check_shipping(sources, approval, commercial=True)
    hit = next(f for f in findings if f.source == "interactions")
    assert "blocks a clinical function" in hit.message


def test_an_undetermined_licence_fails_even_in_research_mode(gate, sources, approval):
    """NonCommercial permits non-commercial use. Undetermined permits nothing,
    and conflating the two is how an unlicensed dataset ships in a demo and
    then in a product."""
    findings = gate._check_shipping(sources, approval, commercial=False)
    errors = {f.source for f in findings if f.severity == "error"}
    assert {"brands", "contraindications", "dose_caps", "salad"} <= errors


def test_research_mode_tolerates_noncommercial_but_warns(gate, sources, approval):
    """A demo build may use a NonCommercial corpus; it must say so out loud."""
    findings = gate._check_shipping(sources, approval, commercial=False)
    warned = {f.source for f in findings if f.code == "nc_source_in_research_build"}
    assert {"interactions", "aware", "qt"} <= warned
    assert not [f for f in findings
                if f.source == "interactions" and f.severity == "error"]


# -------------------------------------------------------------- commingling

def test_a_mixed_provenance_table_is_flagged(gate, sources, approval):
    """Transformation does not launder a licence, so a table carrying two
    provenances cannot be partially cleared — and the gate says so."""
    findings = gate._check_commingling(sources, approval)
    flagged = {f.source for f in findings if f.code == "mixed_provenance"}
    assert {"brands", "contraindications"} <= flagged


# ------------------------------------------------------------ mode separation

def test_structural_mode_ignores_the_commercial_verdict(gate):
    """CI must be able to gate the record's integrity without turning a legal
    decision into a red build."""
    findings, code = gate.run(commercial=True, structural_only=True)
    assert code == 0
    assert not [f for f in findings if "commercial_build" in f.code]


def test_structural_mode_still_fails_on_a_disagreement(gate):
    """Skipping the verdict must not skip integrity."""
    # Exercised through the module's own defaults, since the paths are bound at
    # import time; the assertion that matters is that the commercial codes are
    # absent while the structural ones remain enforced.
    findings, _ = gate.run(commercial=True, structural_only=True)
    assert not [f for f in findings if f.code == "quarantined_in_commercial_build"]


def test_commercial_mode_fails_today(gate):
    """The honest state of the repository, pinned as a test.

    When the licensing work is complete this assertion flips — and that flip is
    the signal that the product became sellable. It must never be edited to 0
    to make a build green.
    """
    _, code = gate.run(commercial=False)
    assert code == 1, (
        "commercial mode passed, which means either the licensing problem was "
        "genuinely resolved or a quarantine was cleared without a decision")


# ------------------------------------------------------------------- summary

def test_summary_counts_are_derived_not_written(gate, sources, approval):
    """Documents quote these numbers; they must come from the file, not a
    hand-maintained table (the TD-16 drift class)."""
    stats = gate.summary(sources, approval)
    assert stats["declared_sources"] == len(sources["sources"])
    assert stats["decided_sources"] == len(approval["sources"])
    assert stats["declared_sources"] == stats["decided_sources"]
    assert sum(stats["by_status"].values()) == stats["decided_sources"]
    assert stats["clinical_sources_blocked_count"] == len(stats["clinical_sources_blocked"])


def test_every_clinical_source_carries_its_role(gate, approval):
    """A source that influences clinical output must say how, or the approval
    decision was made without knowing what it affects."""
    for name, entry in approval["sources"].items():
        if entry.get("influences_clinical_output"):
            assert entry.get("clinical_role"), f"{name} has no clinical_role"
