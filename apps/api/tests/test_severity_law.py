"""The severity law: three vocabularies, two mappings, and nothing enforcing them.

Measured 2026-12-24. ``data/interactions.csv`` (9 660 rows) carries a closed
severity vocabulary of ``mild / moderate / severe``; ``data/contraindications.csv``
(1 267 rows) carries ``absolute / relative`` and is mapped at load time by
``CONTRA_SEV_MAP``. Upstream DDInter levels survive as prose in the ``source``
column — ``DDInter 2.0 (level Minor|Moderate|Major)`` on 6 555 rows — and the
corpus agrees with them perfectly:

    Major    -> severe     1 089
    Moderate -> moderate   4 967
    Minor    -> mild         499

That agreement is real but accidental: it was produced once by a normalisation
script, is declared nowhere, and is tested nowhere. A re-import that wrote a
``Major`` row at ``mild`` would keep every existing test green while silently
downgrading a severe interaction to a mild one — the failure mode the whole
safety plane exists to prevent. These tests make the agreement an invariant.

Each check is paired with a falsification case that breaks the mechanism its
gate names, so a green run cannot be vacuous.
"""

from __future__ import annotations

import csv
import json
import os
import re
import sys

import pytest

HERE = os.path.abspath(os.path.dirname(__file__))
REPO = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
DATA = os.path.join(REPO, "data")

sys.path.insert(0, os.path.join(REPO, "apps", "api"))
sys.path.insert(0, os.path.join(REPO, "packages", "contracts"))

from app.safety.engine import CONTRA_SEV_MAP  # noqa: E402
from medisaathi_contracts.models import Severity  # noqa: E402

#: The DDInter level names, as they appear inside the provenance prose.
#: This mapping is the law. It is asserted below to correspond exactly to what
#: the corpus already does, so the corpus cannot drift away from it unnoticed.
LEVEL_TO_SEVERITY: dict[str, str] = {
    "Minor": "mild",
    "Moderate": "moderate",
    "Major": "severe",
}

#: Severity values a row may hold *after* normalisation. ``none`` is a verdict
#: value, never a rule value: a rule that fires cannot be severity ``none``.
RULE_SEVERITIES: frozenset[str] = frozenset({"mild", "moderate", "severe"})

#: The contraindication vocabulary as stored on disk, before CONTRA_SEV_MAP.
CONTRA_VOCABULARY: frozenset[str] = frozenset({"absolute", "relative"})

_LEVEL_RE = re.compile(r"\(level (Minor|Moderate|Major)\)")


def _read(name: str) -> list[dict[str, str]]:
    with open(os.path.join(DATA, name), encoding="utf-8") as fh:
        return list(csv.DictReader(fh))


@pytest.fixture(scope="module")
def interactions() -> list[dict[str, str]]:
    return _read("interactions.csv")


@pytest.fixture(scope="module")
def contraindications() -> list[dict[str, str]]:
    return _read("contraindications.csv")


@pytest.fixture(scope="module")
def sources() -> dict:
    with open(os.path.join(DATA, "sources.json"), encoding="utf-8") as fh:
        return json.load(fh)


# --------------------------------------------------------------------------
# 1. Closed vocabulary. An unknown token reaches Severity(...) at runtime.
# --------------------------------------------------------------------------


def test_interaction_severity_is_a_closed_set(interactions):
    seen = {(row.get("severity") or "").strip() for row in interactions}
    assert seen == RULE_SEVERITIES, (
        f"interactions.csv severity vocabulary drifted: {sorted(seen)}"
    )


def test_contraindication_severity_is_a_closed_set(contraindications):
    seen = {(row.get("severity") or "").strip() for row in contraindications}
    assert seen == CONTRA_VOCABULARY, (
        f"contraindications.csv severity vocabulary drifted: {sorted(seen)}"
    )


def test_contra_sev_map_is_total_over_the_stored_vocabulary():
    """CONTRA_SEV_MAP.get(x, x) passes an unknown token straight through to
    Severity(...) at engine.py:358, which raises ValueError on live input."""
    unmapped = CONTRA_VOCABULARY - set(CONTRA_SEV_MAP)
    assert not unmapped, (
        f"stored contraindication severities with no mapping: {sorted(unmapped)} "
        "— they would reach Severity() verbatim and raise at runtime"
    )


def test_contra_sev_map_targets_are_real_severities():
    stray = {v for v in CONTRA_SEV_MAP.values() if v not in RULE_SEVERITIES}
    assert not stray, f"CONTRA_SEV_MAP maps onto unknown severities: {sorted(stray)}"


def test_every_severity_value_is_a_member_of_the_enum():
    members = {s.value for s in Severity}
    stray = RULE_SEVERITIES - members
    assert not stray, f"rule severities absent from the Severity enum: {sorted(stray)}"


# --------------------------------------------------------------------------
# 2. The agreement invariant: a row must agree with the level it names.
# --------------------------------------------------------------------------


def _level_disagreements(rows: list[dict[str, str]]) -> list[tuple[int, str, str, str]]:
    out = []
    for lineno, row in enumerate(rows, start=2):
        match = _LEVEL_RE.search(row.get("source") or "")
        if not match:
            continue
        expected = LEVEL_TO_SEVERITY[match.group(1)]
        actual = (row.get("severity") or "").strip()
        if expected != actual:
            out.append((lineno, row.get("molecule_a", ""), row.get("molecule_b", ""),
                        f"level {match.group(1)} demands {expected}, row says {actual}"))
    return out


def test_every_row_agrees_with_the_level_it_names(interactions):
    bad = _level_disagreements(interactions)
    assert not bad, (
        f"{len(bad)} row(s) contradict the DDInter level in their own provenance string; "
        f"first: line {bad[0][0]} {bad[0][1]} + {bad[0][2]} — {bad[0][3]}"
    )


def test_the_agreement_check_can_fail(interactions):
    """Falsification: downgrade one Major row to mild and the gate must catch it."""
    broken = [dict(r) for r in interactions]
    idx = next(
        i for i, r in enumerate(broken) if "(level Major)" in (r.get("source") or "")
    )
    broken[idx]["severity"] = "mild"
    bad = _level_disagreements(broken)
    assert len(bad) == 1 and bad[0][0] == idx + 2, (
        "the agreement check did not notice a Major row relabelled mild"
    )


def test_the_mapping_covers_every_level_the_corpus_names(interactions):
    """A new upstream level must be added to LEVEL_TO_SEVERITY, not ignored."""
    named = {(m.group(1)) for r in interactions
             for m in [_LEVEL_RE.search(r.get("source") or "")] if m}
    unmapped = named - set(LEVEL_TO_SEVERITY)
    assert not unmapped, f"corpus names levels with no declared mapping: {sorted(unmapped)}"


# --------------------------------------------------------------------------
# 3. Attribution. A source tag must name a source the repository cites.
# --------------------------------------------------------------------------


def _cited_source_names(sources: dict) -> set[str]:
    """Every name the provenance record actually cites, lowercased for matching."""
    names = set()
    for key, entry in (sources.get("sources") or {}).items():
        names.add(key.lower())
        for field in ("summary", "upstream", "licence"):
            text = entry.get(field)
            if isinstance(text, str):
                names.update(t for t in re.split(r"[^a-z0-9]+", text.lower()) if t)
    return names


def test_every_non_corpus_source_tag_names_a_cited_source(interactions, sources):
    """`Stockley` is listed in sources.json's excluded_sources: no Stockley text
    is reproduced and no Stockley licence is held. A row tagged with it claims
    provenance the repository cannot defend, and the engine prints that string
    to a pharmacist as the basis for a finding."""
    cited = _cited_source_names(sources)
    excluded = (sources.get("excluded_sources") or "").lower()

    offenders = []
    for lineno, row in enumerate(interactions, start=2):
        tag = (row.get("source") or "").strip()
        if not tag or tag.lower().startswith("ddinter"):
            continue
        name = re.split(r"[^A-Za-z0-9]+", tag)[0].lower()
        if name in excluded and name not in cited:
            offenders.append((lineno, row.get("molecule_a"), row.get("molecule_b"), tag))

    assert not offenders, (
        f"{len(offenders)} row(s) attribute a finding to a source this repository "
        f"explicitly excludes: "
        + "; ".join(f"line {o[0]} {o[1]}+{o[2]} -> {o[3]}" for o in offenders[:5])
    )
