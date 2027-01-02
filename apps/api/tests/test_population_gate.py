"""Population gate tests (hazard H-09).

WHY THIS FILE EXISTS
--------------------
`docs/clinical/CLINICAL_RISK_MANAGEMENT.md` calls H-09 "the weakest control in
the risk file": intended use excludes paediatric, pregnancy, lactation and
renal/hepatic patients, and nothing in the software enforced it. A child's
prescription was screened against adult daily maxima and could return a
confident `pass`.

A `pass` computed against an adult ceiling is the worst possible output, because
it does not read as "we could not check this" — it reads as "this is safe".

The tests below are written so that the gate cannot be quietly weakened:
  * the boundary is asserted both ways (gated refuses, non-gated does not)
  * the refusal is asserted to be a refusal, not a warning banner attached to a
    finding
  * the wording is asserted to make no unsafe claim of its own
  * every product route is asserted to pass contexts, so a future call site that
    forgets cannot inherit the old behaviour silently

The boundary itself (HRD-10) is a clinical decision that has not been made.
These tests pin the *engineering default*, deliberately over-inclusive, so that
narrowing it is a visible act that changes a test rather than a quiet config edit.
"""
from __future__ import annotations

import os
import sys

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

import pytest  # noqa: E402
from app.main import app  # noqa: E402
from app.safety.population import (  # noqa: E402
    POPULATION_GATE_CODES,
    REASON_TOKEN,
    gating_contexts,
    refusal_detail,
)
from fastapi.testclient import TestClient  # noqa: E402

client = TestClient(app)


# ------------------------------------------------------------------ the boundary

@pytest.mark.parametrize("code", [
    "age_under_2", "age_under_4", "age_under_12", "age_under_16", "age_under_18",
])
def test_every_paediatric_band_is_gated(code):
    """A child is a child: the engine has no weight input, so it cannot compute
    a paediatric dose at any band. Missing one band would leave a population
    whose prescriptions are silently judged against adult maxima."""
    assert gating_contexts({code: True}) == [code]


@pytest.mark.parametrize("code", ["pregnancy", "lactation"])
def test_pregnancy_and_lactation_are_gated(code):
    """Excluded by intended use, and the app already collects both."""
    assert gating_contexts({code: True}) == [code]


@pytest.mark.parametrize("code", [
    "renal_severe", "renal_moderate", "hepatic_severe", "hepatic_moderate",
])
def test_renal_and_hepatic_impairment_are_gated(code):
    """The ceiling table carries one renal-adjusted row. That is not coverage."""
    assert gating_contexts({code: True}) == [code]


def test_the_boundary_covers_every_population_code_the_app_collects():
    """If the vocabulary grows, the gate must be revisited deliberately.

    This is the test that fails when someone adds a population context to
    CONTEXT_CODES without deciding whether the gate should see it — the moment
    the decision is cheapest to make.
    """
    from medisaathi_contracts import CONTEXT_CODES

    population_markers = {
        c for c in CONTEXT_CODES
        if c.startswith(("age_under", "renal_", "hepatic_"))
        or c in {"pregnancy", "lactation"}
    }
    assert population_markers <= POPULATION_GATE_CODES, (
        "a population marker exists in the context vocabulary that the gate "
        "does not cover: " + str(sorted(population_markers - POPULATION_GATE_CODES)))


# ------------------------------------------------------- non-gated contexts

@pytest.mark.parametrize("code", [
    "age_over_65",       # lowers specific ceilings; still inside the population
    "peptic_ulcer",
    "heart_failure",
    "epilepsy",
    "asthma_aspirin_sensitive",
    "active_bleeding",
])
def test_an_in_population_condition_does_not_refuse(code):
    """Over-inclusive must not become indiscriminate.

    `age_over_65` is the important case: it lowers citalopram to 20 mg and is a
    routine prescription. Refusing it would block ordinary geriatric care and
    teach users to ignore the refusal.
    """
    assert gating_contexts({code: True}) == []


def test_no_context_at_all_does_not_refuse():
    """Absence of a declaration is not evidence the patient is a child, and
    refusing every undeclared run would make the product unusable. That the
    user may simply not have said is a separate hazard, not this one."""
    assert gating_contexts(None) == []
    assert gating_contexts({}) == []


def test_a_false_flag_does_not_refuse():
    """Context values are booleans; a cleared box is not a declared condition."""
    assert gating_contexts({"age_under_12": False}) == []


def test_multiple_markers_are_reported_together():
    """A renally-impaired child must not be reported as only one of the two:
    the reviewer needs the whole picture."""
    assert gating_contexts({"age_under_12": True, "renal_severe": True}) == [
        "age_under_12", "renal_severe"]


def test_ordering_is_stable():
    """Same input, same sentence, same audit row — order must not vary with
    dict insertion."""
    a = gating_contexts({"renal_severe": True, "age_under_12": True})
    b = gating_contexts({"age_under_12": True, "renal_severe": True})
    assert a == b == sorted(a)


# ------------------------------------------------------------------- wording

def test_the_refusal_never_claims_the_prescription_is_safe():
    """The gate cannot know. Saying 'safe' here would be the very fabrication
    the product must not commit."""
    detail = refusal_detail(["age_under_12"]).lower()
    assert "not a statement that the prescription is safe" in detail
    assert "not evaluated" in detail


def test_the_refusal_never_claims_the_prescription_is_unsafe():
    """It is an uncertainty state, not a finding. Claiming harm would be an
    equally unsupported clinical assertion."""
    detail = refusal_detail(["age_under_12"]).lower()
    assert "dangerous" not in detail
    assert "unsafe" not in detail.replace("not a statement that the prescription is safe", "")


def test_the_refusal_names_the_trigger_and_the_action():
    """An operator must be able to tell why it fired and what to do."""
    detail = refusal_detail(["age_under_12"])
    assert "child under 12" in detail
    assert "pharmacist or physician" in detail


def test_the_refusal_reads_correctly_for_two_markers():
    detail = refusal_detail(["age_under_12", "renal_severe"])
    assert " and " in detail
    assert "child under 12" in detail and "severe renal impairment" in detail


# ------------------------------------------------------- behaviour in the plane

def _start(sample_id: str, context: str = ""):
    return client.post("/api/v1/prescriptions",
                       params={"sample_id": sample_id, "context": context})


@pytest.mark.parametrize("context", ["age_under_12", "pregnancy", "renal_severe"])
def test_the_fixture_route_refuses_an_excluded_patient(context):
    """The product path, not the unit: an excluded patient must get `refused`
    even though RX-001 is a clean adult prescription that would otherwise pass.
    """
    body = _start("RX-001", context).json()
    assert body["meta"]["verdict"] == "refused"
    verdict = body["data"]["verdict"]
    assert verdict["refusal_reason"] == REASON_TOKEN
    assert "outside" in verdict["headline"].lower()


def test_a_clean_adult_prescription_still_passes():
    """The control. Without this the gate could be refusing everything and every
    test above would still pass."""
    body = _start("RX-001").json()
    assert body["meta"]["verdict"] != "refused"


def test_the_gate_reports_provenance():
    """A refusal is a decision and must say why, like every other verdict."""
    body = _start("RX-001", "age_under_12").json()
    prov = body["data"]["verdict"]["provenance"]
    gate_rows = [p for p in prov if p["kind"] == "population_gate"]
    assert len(gate_rows) == 1
    assert "age_under_12" in gate_rows[0]["source"]


def test_the_refusal_survives_a_confirm_round_trip():
    """RES-1 is the precedent: a declared context was dropped on the confirm
    path and a child silently became an adult. The gate must not reintroduce it.

    The confirm endpoint only accepts a brand that resolves in the formulary
    (`api.py`: "brand not in formulary map"), so this uses the same real brands
    the RES-1 regression test uses.
    """
    body = _start("RX-003", "age_under_12").json()
    pid = body["data"]["prescription_id"]
    for item in body["data"]["confirm_queue"]:
        r = client.post(f"/api/v1/prescriptions/{pid}/confirm", json={
            "field_index": item["field_index"],
            "brand_text": "Doxy-1" if "Dox" in item["raw_text"] else "Omez 20",
            "accepted": True})
        assert r.status_code == 200, r.text
        assert r.json()["meta"]["verdict"] == "refused"


def test_a_plan_cannot_be_built_for_an_excluded_patient():
    """The consequential half: a refusal must actually block the plan, or it is
    only a label.

    There is no `/plans` route; the plan surface is
    `GET /prescriptions/{id}/explanation`, which refuses with 409 when
    `queue.blocked_reason()` is set or the verdict is `refused`/`confirm_queue`
    (`api.py`). This asserts the gate's refusal reaches that block, so an
    excluded patient cannot receive a dosing plan.
    """
    body = _start("RX-001", "age_under_12").json()
    pid = body["data"]["prescription_id"]
    r = client.get(f"/api/v1/prescriptions/{pid}/explanation")
    assert r.status_code == 409, (
        f"a plan was produced for a patient outside the validated population "
        f"(status {r.status_code})")


def test_a_plan_is_still_produced_for_an_adult():
    """The control for the test above: 409 must mean 'this patient', not 'this
    endpoint is broken'."""
    body = _start("RX-001").json()
    pid = body["data"]["prescription_id"]
    r = client.get(f"/api/v1/prescriptions/{pid}/explanation")
    assert r.status_code == 200, r.text
