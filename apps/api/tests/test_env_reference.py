"""Tests for the environment-reference register (tools/build_env_reference.py, P5-26).

Pins: the committed register and markdown are a fresh scan of the code; every
listed reference exists; a known variable is classified correctly; check()
names drift when the register misses or invents a variable; the CLI check passes.
"""
from __future__ import annotations

import copy
import importlib.util
import json
import sys
from pathlib import Path

import pytest

REPO = Path(__file__).resolve().parents[3]
TOOL = REPO / "tools" / "build_env_reference.py"
REGISTER = REPO / "data" / "env_reference.json"
DOC = REPO / "docs" / "ENVIRONMENT_REFERENCE.md"


def _load():
    name = "build_env_reference"
    if name in sys.modules:
        return sys.modules[name]
    spec = importlib.util.spec_from_file_location(name, TOOL)
    mod = importlib.util.module_from_spec(spec)
    sys.modules[name] = mod
    spec.loader.exec_module(mod)
    return mod


@pytest.fixture(scope="module")
def mod():
    return _load()


def test_register_matches_a_fresh_scan(mod):
    assert json.loads(REGISTER.read_text(encoding="utf-8")) == mod.build()


def test_markdown_is_current(mod):
    assert DOC.read_text(encoding="utf-8") == mod.render_markdown(mod.build())


def test_every_variable_has_existing_references(mod):
    register = json.loads(REGISTER.read_text(encoding="utf-8"))
    variables = register["variables"]
    assert len(variables) >= 30
    for name, info in variables.items():
        assert info["referenced_in"], name
        for rel in info["referenced_in"]:
            assert (REPO / rel).is_file(), f"{name} references a missing file: {rel}"


def test_classification_of_known_variables(mod):
    variables = mod.build()["variables"]
    # Read by the Python API auth middleware; documented in .env.example?
    api_key = variables["MEDISAATHI_API_KEY"]
    assert "apps/api/app/api_auth.py" in api_key["referenced_in"]
    # The site URL is public web config and is in .env.example + compose.
    site = variables["NEXT_PUBLIC_SITE_URL"]
    assert site["in_env_example"] is True
    assert site["in_compose"] is True
    # A test-harness-only secret is in code but in neither example nor compose.
    e2e = variables["MEDISAATHI_E2E_PASSWORD"]
    assert e2e["in_env_example"] is False
    assert e2e["in_compose"] is False


def test_check_passes_on_the_repository_and_names_drift(mod):
    assert mod.check(mod.build()) == []

    register = json.loads(REGISTER.read_text(encoding="utf-8"))

    # A variable the file lists but the scan does not: "register lists ...".
    missing = copy.deepcopy(register)
    removed = next(iter(missing["variables"]))
    del missing["variables"][removed]
    errors = mod.check(missing)
    assert any(removed in e and "register lists" in e for e in errors), errors

    # A variable the scan has but the file does not: "code references ...".
    extra = copy.deepcopy(register)
    extra["variables"]["MEDISAATHI_NOT_A_REAL_VAR"] = {
        "referenced_in": ["tools/x.py"],
        "in_env_example": False,
        "in_compose": False,
    }
    errors = mod.check(extra)
    assert any("MEDISAATHI_NOT_A_REAL_VAR" in e and "does not list it" in e for e in errors), errors


def test_cli_check_exits_zero(mod):
    assert mod.main(["--check"]) == 0
