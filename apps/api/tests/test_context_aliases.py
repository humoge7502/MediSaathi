"""Declared-context equivalence: one clinical state, two spellings, one law.

The defect this pins was measured against data/contraindications.csv, not
inferred. The rule tables file one condition under two codes:

    qt_prolongation_history  57 molecules
    long_qt_history          42 molecules
    overlap                  15
    union                    84

Both engines matched the patient's declared context with an exact string test,
so a patient who declared one spelling was screened against roughly half the
table. Sotalol, erythromycin, haloperidol and chloroquine sit only under
long_qt_history; abiraterone, crizotinib, dasatinib and doxorubicin only under
qt_prolongation_history. A missing contraindication is the one failure mode this
product may not have, and the split was invisible because every rule still fired
for *somebody* - just not for the person who declared the other name for it.

Two things make this subtle, and both are pinned below:

  * EQUIVALENCE is symmetric. The two QT spellings, and the two G6PD spellings,
    name the same clinical state, so declaring either must reach the whole union.

  * IMPLICATION is one-directional. `alcohol_use_disorder` carries higher-severity
    rules than `alcohol`: metronidazole and tinidazole are `absolute` there and
    only `relative` under `alcohol`. Treating the pair as equivalent would upgrade
    a moderate finding to severe for anyone who simply reports drinking - a false
    positive exactly where a spurious severe alert does the most damage. A person
    with alcohol use disorder does drink alcohol, so the implication runs one way.

`heart_failure` and `hf_refduced` are deliberately NOT aliased: reduced ejection
fraction is a subset of heart failure, not another name for it (71 molecules vs
1, overlap 1). Collapsing them would fire 70 heart-failure rules on a patient who
declared only reduced EF.

The last test compares these tables with the TypeScript twin in
apps/web/src/lib/safety/dataset.ts. A mirrored constant nobody compares is a
mirrored constant that will drift - the same gate shape as the frequency
vocabulary in test_interval_law.py and the dose-cap table in test_dose_caps.py.
"""
from __future__ import annotations

import os
import re

import pytest
from app.safety.engine import SafetyEngine
from medisaathi_contracts import (
    CONTEXT_CODES,
    CONTEXT_EQUIVALENTS,
    CONTEXT_IMPLIES,
    context_reaches,
    context_satisfies,
)

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
DATA_DIR = os.path.join(ROOT, "data")
TS_DATASET = os.path.join(
    ROOT, "apps", "web", "src", "lib", "safety", "dataset.ts")

QT_CODES = ("qt_prolongation_history", "long_qt_history")
G6PD_CODES = ("g6pd_deficiency", "glucose_6_pd_deficiency")


@pytest.fixture(scope="module")
def engine() -> SafetyEngine:
    return SafetyEngine.load(DATA_DIR)


def _reach(engine: SafetyEngine, declared: str, codes: tuple[str, ...]) -> set[str]:
    """Every molecule carrying a rule under `codes` that `declared` reaches.

    Walks the real table rather than a fixture list, so a molecule added to
    either spelling is covered by the assertion without editing this file.
    """
    reached: set[str] = set()
    for row in engine.contraindications:
        if row["condition_code"] not in codes:
            continue
        mol = row["molecule"].strip().lower()
        hits = engine.contraindications_for(mol, {declared: True})
        if any(rule["condition_code"] in codes for rule in hits):
            reached.add(mol)
    return reached


def _table_molecules(engine: SafetyEngine, codes: tuple[str, ...]) -> set[str]:
    """Every molecule the table files under `codes`, alias law ignored."""
    return {
        row["molecule"].strip().lower()
        for row in engine.contraindications
        if row["condition_code"] in codes
    }


# ------------------------------------------------------------------ semantics

def test_equivalence_is_symmetric() -> None:
    assert context_satisfies({"qt_prolongation_history": True}, "long_qt_history")
    assert context_satisfies({"long_qt_history": True}, "qt_prolongation_history")
    assert context_satisfies({"g6pd_deficiency": True}, "glucose_6_pd_deficiency")
    assert context_satisfies({"glucose_6_pd_deficiency": True}, "g6pd_deficiency")


def test_implication_runs_one_way_only() -> None:
    """Alcohol use disorder implies drinking; drinking does not imply the disorder.

    The asymmetry is clinical, not stylistic: metronidazole and tinidazole are
    `absolute` under alcohol_use_disorder and only `relative` under alcohol, so
    a symmetric alias would escalate a moderate finding to severe for anyone who
    reports social drinking.
    """
    assert context_satisfies({"alcohol_use_disorder": True}, "alcohol")
    assert not context_satisfies({"alcohol": True}, "alcohol_use_disorder")


def test_subset_is_not_an_alias() -> None:
    """Reduced EF is a subset of heart failure, never a synonym for it."""
    assert not context_satisfies({"heart_failure": True}, "hf_refduced")
    assert not context_satisfies({"hf_refduced": True}, "heart_failure")


def test_undeclared_and_falsy_contexts_satisfy_nothing() -> None:
    """A falsy value is an undeclared context, never a negative finding."""
    assert not context_satisfies(None, "qt_prolongation_history")
    assert not context_satisfies({}, "qt_prolongation_history")
    assert not context_satisfies({"qt_prolongation_history": False}, "long_qt_history")
    assert not context_satisfies({"qt_prolongation_history": 0}, "long_qt_history")


def test_anonymous_codes_are_unaffected() -> None:
    """A code with no alias still matches itself - an addition, not a gate."""
    assert context_satisfies({"pregnancy": True}, "pregnancy")
    assert not context_satisfies({"lactation": True}, "pregnancy")


def test_list_shaped_twin_agrees_with_the_dict_shaped_one() -> None:
    for left, right in CONTEXT_EQUIVALENTS:
        assert context_reaches([left], right)
        assert context_reaches([right], left)
    for declared, satisfied in CONTEXT_IMPLIES:
        assert context_reaches([declared], satisfied)
        assert not context_reaches([satisfied], declared)


def test_every_alias_code_is_a_declared_context() -> None:
    """An alias naming a code the product never collects is dead law."""
    named = {code for pair in CONTEXT_EQUIVALENTS + CONTEXT_IMPLIES for code in pair}
    assert named <= set(CONTEXT_CODES), sorted(named - set(CONTEXT_CODES))


# ------------------------------------------------------------------ the engine

def test_either_qt_spelling_reaches_the_whole_qt_table(engine: SafetyEngine) -> None:
    """The defect, stated as the assertion it should have failed.

    Before the alias law, declaring one spelling reached 57 or 42 of the 84
    molecules; the other 27 or 42 were unscreened with no finding and no warning.
    """
    table = _table_molecules(engine, QT_CODES)
    assert len(table) > 70, "the QT split is the case this test exists for"

    for declared in QT_CODES:
        reached = _reach(engine, declared, QT_CODES)
        assert reached == table, (
            f"declaring {declared!r} left "
            f"{len(table - reached)} of {len(table)} QT molecules unscreened: "
            f"{sorted(table - reached)[:8]}")


def test_either_g6pd_spelling_reaches_the_whole_g6pd_table(engine: SafetyEngine) -> None:
    table = _table_molecules(engine, G6PD_CODES)
    for declared in G6PD_CODES:
        assert _reach(engine, declared, G6PD_CODES) == table


def test_alcohol_implication_adds_rules_without_escalating_severity(
        engine: SafetyEngine) -> None:
    """AUD reaches every alcohol rule; the alcohol path does not reach AUD's.

    The second half is the one that protects a social drinker from a spurious
    `absolute` metronidazole alert; the first is why the implication exists.
    """
    alcohol_only = _table_molecules(engine, ("alcohol",))
    aud_only = _table_molecules(engine, ("alcohol_use_disorder",))

    reached_by_aud = _reach(engine, "alcohol_use_disorder", ("alcohol",))
    assert reached_by_aud == alcohol_only, sorted(alcohol_only - reached_by_aud)

    reached_by_alcohol = _reach(engine, "alcohol", ("alcohol_use_disorder",))
    stranded = aud_only - alcohol_only
    assert stranded, "the AUD-only molecules are what make this non-symmetric"
    assert not (reached_by_alcohol & stranded), sorted(reached_by_alcohol & stranded)


def test_heart_failure_declaration_is_not_widened(engine: SafetyEngine) -> None:
    """The control: an unaliased code reaches its own rows and no others.

    Reduced EF is clinically a subset of heart failure, but the rule tables are
    keyed differently and the engine must NOT bridge them. Both directions are
    asserted, because a one-directional alias shows up as a widening in exactly
    one of them and would otherwise slip through: declaring hf_refduced must not
    fire the 71 heart-failure rules (the false-positive flood this exclusion
    exists to prevent), and declaring heart_failure must not fire the one
    reduced-EF rule.
    """
    hf = _table_molecules(engine, ("heart_failure",))
    hf_ref = _table_molecules(engine, ("hf_refduced",))
    assert hf_ref != hf, "if these ever collapse, the exclusion must be revisited"

    # Each spelling reaches its own rows in full - the law is additive.
    assert _reach(engine, "heart_failure", ("heart_failure",)) == hf
    assert _reach(engine, "hf_refduced", ("hf_refduced",)) == hf_ref

    # And neither reaches into the other's rows.
    assert _reach(engine, "hf_refduced", ("heart_failure",)) == set()
    assert _reach(engine, "heart_failure", ("hf_refduced",)) == set()


# ------------------------------------------------------------------ cross-tier

def _ts_tuples(source: str, name: str) -> list[tuple[str, str]]:
    """The pairs of one const array in dataset.ts.

    Anchored on `export const <name>` because the JSDoc above the block names
    both tables ("`CONTEXT_EQUIVALENTS` / `CONTEXT_IMPLIES`"), and an unanchored
    search for the second name matched that prose first and captured the first
    table's pairs — a test that passed while comparing a block to itself.
    """
    block = re.search(
        rf"export const {name}\b[^=]*=\s*\[(.*?)\n\];", source, re.S)
    assert block, f"{name} not declared in dataset.ts"
    return re.findall(r'\[\s*"(\w+)"\s*,\s*"(\w+)"\s*\]', block.group(1))


def test_the_two_tiers_declare_the_same_alias_tables() -> None:
    """A law enforced in one plane and not the other is a verdict divergence."""
    with open(TS_DATASET, encoding="utf-8") as f:
        source = f.read()

    assert tuple(_ts_tuples(source, "CONTEXT_EQUIVALENTS")) == CONTEXT_EQUIVALENTS
    assert tuple(_ts_tuples(source, "CONTEXT_IMPLIES")) == CONTEXT_IMPLIES
