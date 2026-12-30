"""Tests for the release gate (tools/release_gate.py).

The gate composes the commercial dataset gate and the commercial rule-registry
gate into one verdict. Today that verdict must be NOT READY — the whole point
is that a green test suite does not make a release shippable. The positive
path is tested by replacing the four checkers, so the plumbing (summary shape,
exit code, refs) is verified without pretending the real gates pass.
"""
from __future__ import annotations

import importlib.util
import json
import sys
from pathlib import Path

import pytest

REPO = Path(__file__).resolve().parents[3]
GATE_PATH = REPO / "tools" / "release_gate.py"


def _load():
    if "release_gate" in sys.modules:
        return sys.modules["release_gate"]
    spec = importlib.util.spec_from_file_location("release_gate", GATE_PATH)
    mod = importlib.util.module_from_spec(spec)
    sys.modules["release_gate"] = mod
    assert spec.loader is not None
    spec.loader.exec_module(mod)
    return mod


@pytest.fixture(scope="module")
def rg():
    return _load()


def test_release_gate_fails_today_naming_both_human_gates(rg):
    out = rg.summarize(rg.evaluate())
    assert out["decision"] == "NOT READY"
    assert "dataset_rights" in out["failing_gates"]
    assert "rule_approval" in out["failing_gates"]
    # The dataset gate names blocked datasets by their human decision ref.
    assert "HRD-02" in out["blocking_decisions"]  # DDInter NonCommercial
    assert "HRD-12" in out["blocking_decisions"]  # no clinical reviewer (T6 = 0)


def test_derived_provenance_gates_pass_today(rg):
    """The two provenance gates are engineering questions and must be green."""
    out = rg.summarize(rg.evaluate())
    by_id = {g["gate_id"]: g for g in out["gates"]}
    assert by_id["data_manifest"]["ok"] is True
    assert by_id["rule_registry_derived"]["ok"] is True
    assert by_id["rule_approval"]["ok"] is False
    assert by_id["dataset_rights"]["ok"] is False


def test_main_exits_1_and_prints_json(rg, capsys):
    code = rg.main(["--json"])
    assert code == 1
    payload = json.loads(capsys.readouterr().out)
    assert payload["decision"] == "NOT READY"
    assert set(payload) >= {"decision", "gates", "failing_gates", "blocking_decisions"}
    assert all({"gate_id", "question", "ok", "detail", "blockers"} <= set(g) for g in payload["gates"])


def test_all_gates_green_when_checkers_pass(rg, monkeypatch):
    class _FakeGate:
        APPROVAL = REPO / "data" / "dataset_approval.json"

        @staticmethod
        def run(commercial=True, structural_only=False):
            return [], 0

        @staticmethod
        def _load(_path):
            return {"sources": {}}

    monkeypatch.setitem(sys.modules, "check_dataset_approval", _FakeGate)
    monkeypatch.setitem(sys.modules, "check_rule_registry", _FakeGate)
    from ml import manifest as ds_manifest
    monkeypatch.setattr(ds_manifest, "verify_manifest", lambda: (True, []))
    import build_rule_registry as builder
    monkeypatch.setattr(builder, "diff_against_file", lambda: [])

    out = rg.summarize(rg.evaluate())
    assert out["decision"] == "SHIPPABLE"
    assert out["failing_gates"] == []
    assert out["blocking_decisions"] == []
    assert rg.main([]) == 0


def test_stale_registry_is_a_failing_gate(rg, monkeypatch):
    import build_rule_registry as builder
    monkeypatch.setattr(builder, "diff_against_file",
                        lambda: ["CR-DDI.rule_count: registry disagrees with the shipped corpus"])
    res = rg.check_rule_registry_derived()
    assert res.ok is False
    assert res.blockers and res.blockers[0].ref == "data/rule_registry.json"


def test_manifest_mismatch_is_a_failing_gate(rg, monkeypatch):
    from ml import manifest as ds_manifest
    monkeypatch.setattr(ds_manifest, "verify_manifest",
                        lambda: (False, ["data/brands.csv sha mismatch"]))
    res = rg.check_data_manifest()
    assert res.ok is False
    assert "sha mismatch" in res.blockers[0].message


def test_dataset_gate_maps_blockers_to_human_decision_refs(rg):
    res = rg.check_dataset_rights()
    assert res.ok is False
    refs = {b.ref for b in res.blockers}
    assert "HRD-02" in refs  # interactions/DDInter
    assert "HRD-06" in refs  # qt/CredibleMeds
    assert all(b.message for b in res.blockers)


def test_rule_gate_blocks_on_unapproved_families(rg):
    res = rg.check_rule_approval()
    assert res.ok is False
    assert res.blockers
    assert {b.ref for b in res.blockers} == {"HRD-12"}
    assert any("rule_not_approved" in b.message for b in res.blockers)
