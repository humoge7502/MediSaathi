"""Tests for the commingled-strata register (tools/build_strata_register.py, tracker P1-10).

The register is derived truth over the provenance columns of two shipped tables
(`brands.csv` `source`, `salad_confusables.csv` `type`). These tests pin:

* the committed register matches a fresh derivation from the files;
* the measured stratum counts (brands 2,836 = 2,218 + 606 + 12; salad 318 =
  196 + 122), with zero unclassified rows;
* the comparators actually fail on a mutated register or a mutated file
  (negative-first, the same law as the rule-registry gate tests);
* an unknown provenance value on a row is reported as an unclassified error.

They deliberately do NOT assert anything about licences: the split is
engineering classification only (HRD-01 / HRD-08 stay open).
"""
from __future__ import annotations

import copy
import importlib.util
import json
import sys
from pathlib import Path

import pytest

REPO = Path(__file__).resolve().parents[3]
REGISTER_PATH = REPO / "data" / "strata_register.json"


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
def builder():
    return _load("build_strata_register", REPO / "tools" / "build_strata_register.py")


@pytest.fixture()
def reg() -> dict:
    return json.loads(REGISTER_PATH.read_text(encoding="utf-8"))


def test_committed_register_matches_a_fresh_derivation(builder):
    assert builder.check() == []
    fresh = builder.derive()
    committed = json.loads(REGISTER_PATH.read_text(encoding="utf-8"))
    assert builder.compare(committed, fresh) == []


def test_measured_stratum_counts(builder, reg):
    ds = reg["datasets"]
    assert set(ds) == {"brands", "salad_confusables"}
    assert reg["schema"] == "medisaathi.strata_register.v1"

    brands = {s["id"]: s["rows"] for s in ds["brands"]["strata"]}
    assert ds["brands"]["rows"] == 2836
    assert brands["jan_aushadhi_family"] == 2218
    assert brands["indian_market_brand"] == 606
    assert brands["medisaathi_curated"] == 12
    assert brands["unclassified"] == 0
    assert sum(brands.values()) == ds["brands"]["rows"]

    salad = {s["id"]: s["rows"] for s in ds["salad_confusables"]["strata"]}
    assert ds["salad_confusables"]["rows"] == 318
    assert salad["ismp_derived"] == 196
    assert salad["repo_derived"] == 122
    assert salad["unclassified"] == 0
    assert sum(salad.values()) == ds["salad_confusables"]["rows"]


def test_compare_detects_a_changed_count(builder, reg):
    mutated = copy.deepcopy(reg)
    mutated["datasets"]["brands"]["strata"][0]["rows"] += 1
    errors = builder.compare(mutated, builder.derive())
    assert any("brands.strata" in e for e in errors), errors


def test_compare_detects_a_missing_dataset_and_a_changed_hash(builder, reg):
    mutated = copy.deepcopy(reg)
    mutated["datasets"].pop("salad_confusables")
    errors = builder.compare(mutated, builder.derive())
    assert any("dataset set mismatch" in e for e in errors), errors

    mutated2 = copy.deepcopy(reg)
    mutated2["datasets"]["brands"]["sha256"] = "0" * 64
    errors2 = builder.compare(mutated2, builder.derive())
    assert any("brands.sha256" in e for e in errors2), errors2


def test_classifiers(builder):
    f = builder.classify_brand_source
    assert f("Jan Aushadhi PMBJP (2026-09 approx)") == "jan_aushadhi_family"
    assert f("Jan Aushadhi (PMBJP) catalog — Cardiovascular System (CVS)") == "jan_aushadhi_family"
    assert f("Indian market brand (MRP approx)") == "indian_market_brand"
    assert f("MediSaathi curated") == "medisaathi_curated"
    assert f("some other upstream") == "unclassified"
    g = builder.classify_salad_type
    assert g("fda_ismp_curated") == "ismp_derived"
    assert g("generic_level") == "ismp_derived"
    assert g("edit_distance") == "repo_derived"
    assert g("in_formulary") == "repo_derived"
    assert g("new_type") == "unclassified"


def test_an_unknown_provenance_value_fails_the_gate(builder, tmp_path, monkeypatch):
    # A two-row brands table: one recognised source, one unknown.
    fake = tmp_path / "brands.csv"
    fake.write_text(
        "brand,molecule,form,atc,aware_class,jas_price_inr,source\n"
        "A,amoxicillin,tablet,J01CA04,Access,1,Indian market brand (MRP approx)\n"
        "B,amoxicillin,tablet,J01CA04,Access,1,upstream unknown\n",
        encoding="utf-8",
    )
    monkeypatch.setattr(builder, "BRANDS_PATH", fake)
    derived = builder.derive()
    brands = {s["id"]: s["rows"] for s in derived["datasets"]["brands"]["strata"]}
    assert brands["unclassified"] == 1

    register = tmp_path / "strata_register.json"
    register.write_text(json.dumps(derived), encoding="utf-8")
    errors = builder.check(register)
    assert any("unclassified" in e for e in errors), errors
