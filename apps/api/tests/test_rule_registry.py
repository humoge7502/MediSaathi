"""Tests for the clinical rule registry and its gate (tools/check_rule_registry.py).

WHY THESE EXIST
---------------
`docs/clinical/SAFETY_ENGINE_SPECIFICATION.md` §5.1 calls the absence of a
per-rule identity "the largest gap against the rule-registry requirement".
The registry (`data/rule_registry.json`) closes the *schema* half of that gap;
the gate refuses a dishonest state. Both halves can rot silently, so the tests
are negative-first: each mutates a copy of the real registry into a known-bad
state and asserts the gate names the defect.

What the tests deliberately do NOT assert: that any rule is approved. T6 = 0 is
the honest state (HRD-12) and a test pins it so a fabricated approval cannot
land quietly.
"""
from __future__ import annotations

import copy
import importlib.util
import json
import sys
from pathlib import Path

import pytest

REPO = Path(__file__).resolve().parents[3]
REGISTRY_PATH = REPO / "data" / "rule_registry.json"
APPROVALS_PATH = REPO / "data" / "rule_approvals.json"
WORKFLOW_DOC = REPO / "docs" / "CLINICAL_RULE_APPROVAL_WORKFLOW.md"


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
def rr():
    return _load("rule_registry", REPO / "tools" / "rule_registry.py")


@pytest.fixture(scope="module")
def builder():
    return _load("build_rule_registry", REPO / "tools" / "build_rule_registry.py")


@pytest.fixture(scope="module")
def gate():
    return _load("check_rule_registry", REPO / "tools" / "check_rule_registry.py")


@pytest.fixture()
def reg() -> dict:
    with open(REGISTRY_PATH, encoding="utf-8") as f:
        return json.load(f)


@pytest.fixture()
def approvals() -> dict:
    with open(APPROVALS_PATH, encoding="utf-8") as f:
        return json.load(f)


def _codes(findings) -> set[str]:
    return {f.code for f in findings if f.severity == "error"}


def _fam(reg: dict, family_id: str) -> dict:
    return next(f for f in reg["families"] if f["family_id"] == family_id)


# ------------------------------------------------------------- the honest state


def test_structural_gate_passes_on_the_committed_registry(gate):
    findings, code = gate.run(commercial=False, structural_only=True)
    assert code == 0, [str(f) for f in findings]
    assert not [f for f in findings if f.severity == "error"]


def test_commercial_gate_fails_today_and_says_why(gate):
    """The registry is honest: every rule is draft, so a commercial build is refused."""
    findings, code = gate.run(commercial=True)
    assert code == 1
    codes = _codes(findings)
    assert "rule_not_approved" in codes
    assert "dataset_not_cleared" in codes
    # Both halves must be named, not just the weaker one.
    assert sum(1 for f in findings if f.code == "rule_not_approved") == 23
    assert sum(1 for f in findings if f.code == "dataset_not_cleared") == 7


def test_no_rule_is_approved_today(reg, approvals):
    """T6 = 0. A test pins it so a fabricated approval cannot land quietly."""
    assert approvals["approvals"] == []
    s = reg["summary"]
    assert s["family_states"]["approved"] == 0
    assert s["approved_rules"] == 0
    assert s["t6_approved_rules"] == 0
    for fam in reg["families"]:
        assert fam["approval_state"] == "draft"
        assert fam["reviewer_id"] is None
        assert fam["reviewer_credential"] is None
        assert fam["reviewed_at"] is None
        assert fam["approved_at"] is None
        assert fam["evidence_tier"] != "T6"


def test_registry_is_not_stale(builder, reg):
    assert builder.diff_against_file() == []
    assert builder.build() == reg


# ------------------------------------------------------------- shape + fields


def test_every_family_carries_every_required_field(builder, gate, reg):
    for fam in reg["families"]:
        for field in builder.REQUIRED_FIELDS:
            assert field in fam, f"{fam['family_id']} missing {field}"


def test_required_fields_cover_the_workflow_record(builder):
    """Every field docs/CLINICAL_RULE_APPROVAL_WORKFLOW.md §1 names has a home."""
    workflow = WORKFLOW_DOC.read_text(encoding="utf-8")
    for phrase in ("Rule ID", "Description", "Source and source version",
                   "Applicable population", "Exclusions", "Required inputs",
                   "Output", "Known limitations", "Risk classification pending review",
                   "Author", "Reviewer", "Approval status", "Last review date",
                   "Regression tests"):
        assert phrase in workflow, f"workflow doc lost the phrase {phrase!r}"
    for field in ("family_id", "description", "source_authority", "source_citation",
                  "source_version", "applicable_population", "exclusions", "required_inputs",
                  "output", "known_limitations", "risk_classification_pending_review",
                  "author", "reviewer_id", "approval_state", "reviewed_at",
                  "regression_tests"):
        assert field in builder.REQUIRED_FIELDS


def test_missing_field_is_an_error(gate, reg):
    fam = _fam(reg, "CR-DDI")
    del fam["known_limitations"]
    assert "missing_field" in _codes(gate._check_shape(reg))


def test_unknown_evidence_tier_is_an_error(gate, reg):
    _fam(reg, "CR-DDI")["evidence_tier"] = "T9"
    assert "bad_tier" in _codes(gate._check_shape(reg))


def test_empty_limitations_list_is_an_error(gate, reg):
    _fam(reg, "CR-DDI")["known_limitations"] = []
    assert "no_limitations" in _codes(gate._check_shape(reg))


# ------------------------------------------------------------- state honesty


def test_approved_state_without_a_reviewer_is_an_error(gate, reg):
    fam = _fam(reg, "CR-CONTEXT")
    fam["approval_state"] = "approved"
    fam["evidence_tier"] = "T6"
    codes = _codes(gate._check_states(reg))
    assert "unbacked_state" in codes
    # every missing reviewer field is named, not just the first
    msgs = " ".join(f.message for f in gate._check_states(reg))
    assert "reviewer_id" in msgs and "reviewer_credential" in msgs and "approved_at" in msgs


def test_approved_state_requires_tier_six(gate, reg):
    fam = _fam(reg, "CR-CONTEXT")
    fam["approval_state"] = "approved"
    fam["reviewer_id"] = "x"
    fam["reviewer_credential"] = "y"
    fam["reviewed_at"] = "2026-12-30"
    fam["approved_at"] = "2026-12-30"
    fam["effective_from"] = "2026-12-30"
    fam["expires_at"] = "2027-12-30"
    assert "approved_not_t6" in _codes(gate._check_states(reg))


def test_tier_six_without_approval_is_an_error(gate, reg):
    _fam(reg, "CR-CONTEXT")["evidence_tier"] = "T6"
    assert "t6_not_approved" in _codes(gate._check_states(reg))


def test_draft_family_carrying_a_reviewer_is_an_error(gate, reg):
    _fam(reg, "CR-CONTEXT")["reviewer_id"] = "Dr Somebody"
    assert "draft_with_reviewer" in _codes(gate._check_states(reg))


def test_unknown_state_is_an_error(gate, reg):
    _fam(reg, "CR-CONTEXT")["approval_state"] = "approved-ish"
    assert "bad_state" in _codes(gate._check_states(reg))


# ------------------------------------------------------------- derived truth


def test_stale_rule_count_is_an_error(gate, reg):
    _fam(reg, "CR-DDI")["rule_count"] = 1
    assert "stale_count" in _codes(gate._check_derived(reg))


def test_stale_evidence_split_is_an_error(gate, reg):
    _fam(reg, "CR-CI")["evidence_split"]["evidence_tag"]["(none)"] = 0
    assert "stale_split" in _codes(gate._check_derived(reg))


def test_stale_corpus_hash_is_an_error(gate, reg):
    _fam(reg, "CR-DDI")["corpus_sha256"] = "0" * 64
    assert "stale_hash" in _codes(gate._check_derived(reg))


def test_licence_disagreeing_with_the_sources_manifest_is_an_error(gate, reg):
    _fam(reg, "CR-DDI")["source_licence"] = "MIT"
    assert "stale_licence" in _codes(gate._check_derived(reg))


def test_unknown_dataset_is_an_error(gate, reg):
    _fam(reg, "CR-DDI")["dataset_id"] = "not_a_dataset"
    assert "unknown_dataset" in _codes(gate._check_derived(reg))


def test_missing_regression_test_path_is_an_error(gate, reg):
    _fam(reg, "CR-DDI")["regression_tests"].append("apps/api/tests/test_does_not_exist.py")
    assert "missing_test" in _codes(gate._check_derived(reg))


def test_stale_registry_file_is_an_error(gate, builder, monkeypatch, tmp_path, reg):
    # A committed registry that disagrees with a fresh build must fail the gate.
    # The mutation goes to a temporary copy so the real file is never touched.
    bad = copy.deepcopy(reg)
    _fam(bad, "CR-DDI")["description"] = "tampered"
    stale = tmp_path / "rule_registry.json"
    stale.write_text(json.dumps(bad), encoding="utf-8")
    monkeypatch.setattr(builder, "REGISTRY_PATH", stale)
    problems = builder.diff_against_file()
    assert any("CR-DDI.description" in p for p in problems)
    assert "stale_registry" in _codes(gate._check_derived(reg))


# ------------------------------------------------------------- overlay rules


def _valid_approval_entry(rule_id: str) -> dict:
    return {
        "rule_id": rule_id, "approval_state": "approved",
        "reviewer_id": "Reviewer Name", "reviewer_credential": "MBBS, MD Pharmacology",
        "reviewed_at": "2026-12-30", "approved_at": "2026-12-30",
        "effective_from": "2026-12-30", "expires_at": "2027-12-30",
        "supersedes": None, "change_rationale": "initial clinical sign-off",
    }


def test_overlay_entry_missing_a_reviewer_is_rejected(gate, reg):
    entry = _valid_approval_entry("CR-CONTEXT")
    entry["reviewer_id"] = None
    findings = gate._check_overlay({"manifest_version": "medisaathi.rule-approvals/1",
                                    "approvals": [entry]}, reg)
    assert "overlay_unbacked_state" in _codes(findings)


def test_overlay_cannot_approve_a_fabricated_rule_id(gate, reg):
    entry = _valid_approval_entry("CR-DDI-deadbeef00")
    findings = gate._check_overlay({"manifest_version": "medisaathi.rule-approvals/1",
                                    "approvals": [entry]}, reg)
    assert "overlay_unknown_rule" in _codes(findings)


def test_overlay_duplicate_rule_id_is_rejected(gate, reg):
    e1 = _valid_approval_entry("CR-CONTEXT")
    e2 = _valid_approval_entry("CR-CONTEXT")
    findings = gate._check_overlay({"manifest_version": "medisaathi.rule-approvals/1",
                                    "approvals": [e1, e2]}, reg)
    assert "overlay_duplicate" in _codes(findings)


def test_overlay_missing_field_is_rejected(gate, reg):
    entry = _valid_approval_entry("CR-CONTEXT")
    del entry["expires_at"]
    findings = gate._check_overlay({"manifest_version": "medisaathi.rule-approvals/1",
                                    "approvals": [entry]}, reg)
    assert "overlay_missing_field" in _codes(findings)


def test_overlay_approval_promotes_a_family_to_t6(builder, reg):
    families = copy.deepcopy(reg["families"])
    approvals = {"approvals": [_valid_approval_entry("CR-CONTEXT")]}
    approved_rules, t6 = builder._apply_approvals(families, approvals)
    fam = _fam({"families": families}, "CR-CONTEXT")
    assert fam["approval_state"] == "approved"
    assert fam["evidence_tier"] == "T6"
    assert fam["reviewer_id"] == "Reviewer Name"
    assert approved_rules == 1 and t6 == 1


def test_row_approval_counts_the_row_without_promoting_the_family(builder, rr, reg):
    families = copy.deepcopy(reg["families"])
    row_id = rr.corpus_rows("CI")[0]["rule_id"]
    approvals = {"approvals": [_valid_approval_entry(row_id)]}
    approved_rules, t6 = builder._apply_approvals(families, approvals)
    fam = _fam({"families": families}, "CR-CI")
    assert fam["approval_state"] == "draft"
    assert fam["evidence_tier"] == "T1"
    assert approved_rules == 1 and t6 == 1


# ------------------------------------------------------------- identity law


def test_rule_id_is_content_derived_and_stable(rr):
    a = rr.rule_id("CI", "paracetamol|renal_severe")
    assert a == rr.rule_id("CI", "paracetamol|renal_severe")
    assert a.startswith("CR-CI-") and len(a) == len("CR-CI-") + 10
    assert a != rr.rule_id("CI", "paracetamol|hepatic_severe")
    assert a != rr.rule_id("DDI", "paracetamol|renal_severe")


def test_key_normalisation_is_case_and_whitespace_folded(rr):
    assert rr.norm("  Amoxicillin  ") == "amoxicillin"
    assert rr.norm("Amoxicillin   Clavulanate") == "amoxicillin clavulanate"
    assert rr.pair_key("Warfarin", "Amiodarone") == rr.pair_key("amiodarone", "warfarin")


def test_every_row_id_is_unique_across_families(rr, reg):
    ids = []
    for fam in reg["families"]:
        ids.extend(r["rule_id"] for r in rr.rows_for(fam["family"], {"source": fam["source"]}))
    assert len(ids) == len(set(ids)) == reg["summary"]["total_rules"]


def test_lookup_returns_the_per_rule_record_with_family_fields(rr):
    row = rr.corpus_rows("CI")[0]
    rec = rr.lookup(row["rule_id"])
    assert rec is not None
    assert rec["rule_id"] == row["rule_id"]
    assert rec["row"]["molecule"] == row["molecule"]
    assert rec["approval_state"] == "draft"
    assert rec["reviewer_id"] is None
    assert "applicable_population" in rec and "regression_tests" in rec
    assert rr.lookup("CR-CI")["family_id"] == "CR-CI"
    assert rr.lookup("CR-NOPE-0000000000") is None


# ------------------------------------------------------------- measured splits
# These numbers are the ones docs/CLINICAL_DATA_PROVENANCE.md quotes; pinning
# them here means a corpus edit that changes the provenance picture cannot pass
# silently — the registry must be rebuilt and the doc updated with it.


def test_measured_splits_match_the_provenance_record(rr):
    ci = rr.corpus_stats("CI")
    assert ci["rows"] == 1267
    assert ci["evidence_tag"] == {"FDA SPL": 677, "(none)": 571, "EMC": 14, "CLASS": 5}
    ddi = rr.corpus_stats("DDI")
    assert ddi["rows"] == 9660
    assert ddi["source_bucket"]["DDInter"] == 6572
    assert ddi["source_bucket"]["DDInter coverage pattern (mechanism repo-authored)"] == 3084
    assert ddi["source_bucket"]["DDInter"] + ddi["source_bucket"][
        "DDInter coverage pattern (mechanism repo-authored)"] == 9656
    assert ddi["source_bucket"]["BMJ"] == 3
    salad = rr.corpus_stats("SALAD")
    assert salad["type"]["fda_ismp_curated"] + salad["type"]["generic_level"] == 196
    assert salad["type"]["edit_distance"] + salad["type"]["in_formulary"] == 122
    assert rr.corpus_stats("DOSE")["rows"] == 305
    assert rr.corpus_stats("DOSE")["review_status"] == {"curated": 278, "adjudicated": 27}
    assert rr.corpus_stats("QT")["rows"] == 47
    assert rr.corpus_stats("FORMULARY")["rows"] == 2836


def test_all_seven_clinical_corpora_are_not_cleared(rr, reg):
    cleared = {"CLEARED", "CLEARED_WITH_CONDITIONS"}
    corpus = [f for f in reg["families"] if f["source"] == "corpus"]
    assert len(corpus) == 7
    for fam in corpus:
        assert fam["dataset_approval_status"] not in cleared, fam["family_id"]


def test_code_family_count_matches_the_engine_constants(rr):
    assert len(rr.code_rows("GATE-POP")) == 11
    assert len(rr.code_rows("INTERVAL")) == 6
    assert len(rr.code_rows("GATE-CONF")) == 1
