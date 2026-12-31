"""Tests for the repository governance files (tracker P11-3 / P11-4).

The mandate's Phase Eleven asks for PR/issue templates, CODEOWNERS, dependency
update automation and a documented release/changelog process. Everything in
that list that is a *repository file* is pinned here; branch protection and the
other GitHub *settings* are explicitly not applied (docs/GITHUB_GOVERNANCE.md,
P11-3) and no test pretends otherwise.
"""
from __future__ import annotations

from pathlib import Path

REPO = Path(__file__).resolve().parents[3]
GOV = REPO / "docs" / "GITHUB_GOVERNANCE.md"


def test_dependabot_covers_the_four_ecosystems():
    text = (REPO / ".github" / "dependabot.yml").read_text(encoding="utf-8")
    assert "version: 2" in text
    for needle in (
        'package-ecosystem: "github-actions"',
        'package-ecosystem: "pip"',
        'package-ecosystem: "bun"',
        'package-ecosystem: "docker"',
        'directory: "/apps/api"',
        'directory: "/apps/web"',
    ):
        assert needle in text, needle
    assert text.count('package-ecosystem: "docker"') == 2


def test_codeowners_exists_and_names_the_owner():
    text = (REPO / ".github" / "CODEOWNERS").read_text(encoding="utf-8")
    lines = [line.strip() for line in text.splitlines() if line.strip() and not line.strip().startswith("#")]
    assert lines, "CODEOWNERS has no rule"
    assert any(line.startswith("* @") for line in lines), lines


def test_templates_and_policy_documents_exist_and_are_not_empty():
    for rel in (
        ".github/PULL_REQUEST_TEMPLATE.md",
        ".github/ISSUE_TEMPLATE/bug_report.md",
        ".github/ISSUE_TEMPLATE/safety_security.md",
        "SECURITY.md",
        "CODE_OF_CONDUCT.md",
        "CONTRIBUTING.md",
        "CHANGELOG.md",
    ):
        path = REPO / rel
        assert path.is_file(), f"missing governance file: {rel}"
        assert path.stat().st_size > 200, f"governance file looks empty: {rel}"


def test_governance_doc_names_the_settings_it_does_not_apply():
    text = GOV.read_text(encoding="utf-8")
    assert "NOT applied" in text
    for setting in ("Branch protection on `main`", "Secret scanning + push protection"):
        assert setting in text, setting
    # The required-check names it recommends must be the real ci.yml job names.
    ci = (REPO / ".github" / "workflows" / "ci.yml").read_text(encoding="utf-8")
    for job in (
        "secret scan",
        "api (python)",
        "web (next.js)",
        "web e2e (playwright)",
        "container tier (compose build + smoke)",
        "dependency review (PRs)",
    ):
        assert f"name: {job}" in ci, f"ci.yml lost the job {job!r}"
        assert job in text, f"GITHUB_GOVERNANCE.md does not name the check {job!r}"


def test_release_process_states_no_tags_exist_and_the_gate_is_the_precondition():
    text = GOV.read_text(encoding="utf-8")
    assert "No release tags exist yet" in text
    assert "tools/release_gate.py" in text
    assert "NOT READY" in text
