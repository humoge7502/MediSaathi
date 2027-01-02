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


# ---- static gates added for the Phase Seven list: migrations + route guards ----

def test_migration_and_route_gates_pass_on_the_repository(rg):
    out = rg.summarize(rg.evaluate())
    by_id = {g["gate_id"]: g for g in out["gates"]}
    assert by_id["migrations_safe"]["ok"] is True
    assert by_id["route_guards"]["ok"] is True


def test_migrations_gate_fails_on_a_missing_table_or_a_destructive_statement(rg, tmp_path):
    schema = tmp_path / "apps" / "web" / "prisma" / "schema.prisma"
    schema.parent.mkdir(parents=True)
    schema.write_text("model Alpha {\n  id String @id\n}\n\nmodel Beta {\n  id String @id\n}\n", encoding="utf-8")
    mig = tmp_path / "apps" / "web" / "prisma" / "migrations" / "0001_init" / "migration.sql"
    mig.parent.mkdir(parents=True)

    # Only Alpha created → Beta is missing.
    mig.write_text('CREATE TABLE "Alpha" ("id" TEXT NOT NULL PRIMARY KEY);\n', encoding="utf-8")
    res = rg.check_migrations_safe(tmp_path)
    assert res.ok is False
    assert any("Beta" in b.message for b in res.blockers)

    # Both created, but the migration drops a table → destructive.
    mig.write_text(
        'CREATE TABLE "Alpha" ("id" TEXT NOT NULL PRIMARY KEY);\n'
        'CREATE TABLE "Beta" ("id" TEXT NOT NULL PRIMARY KEY);\n'
        'DROP TABLE "Beta";\n',
        encoding="utf-8",
    )
    res = rg.check_migrations_safe(tmp_path)
    assert res.ok is False
    assert any("DROP TABLE" in b.message for b in res.blockers)


def test_route_guard_gate_fails_on_an_unguarded_private_route(rg, tmp_path):
    api = tmp_path / "apps" / "web" / "src"
    (api / "lib").mkdir(parents=True)
    (api / "lib" / "auth-gate.ts").write_text(
        'const PUBLIC_PATHS: ReadonlySet<string> = new Set([\n  "/api/public",\n]);\n'
        'const AUTH_PREFIX = "/api/auth/";\n',
        encoding="utf-8",
    )

    def route(*parts: str):
        d = api / "app" / "api"
        for p in parts:
            d = d / p
        d.mkdir(parents=True, exist_ok=True)
        return d / "route.ts"

    route("public").write_text("export async function GET() {}\n", encoding="utf-8")
    route("auth", "login").write_text("export async function POST() {}\n", encoding="utf-8")
    route("patients").write_text(
        'export async function GET() {\n  const g = await guardWith("read");\n'
        "  if (isRefusal(g)) return g;\n}\n",
        encoding="utf-8",
    )
    ok_res = rg.check_route_guards(tmp_path)
    assert ok_res.ok is True, ok_res.blockers

    route("evil").write_text("export async function GET() { return 'leak'; }\n", encoding="utf-8")
    bad = rg.check_route_guards(tmp_path)
    assert bad.ok is False
    assert any("/api/evil" in b.message and "does not call guard()" in b.message for b in bad.blockers)


def test_new_gates_are_listed_in_the_gate_table(rg):
    ids = [gid for gid, _fn in rg.GATES]
    assert ids == ["dataset_rights", "rule_approval", "data_manifest", "rule_registry_derived",
                   "migrations_safe", "route_guards"]
