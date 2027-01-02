"""Population gate — refuse a verdict outside the validated population.

WHAT THIS IS FOR (hazard H-09)
------------------------------
`docs/clinical/INTENDED_USE.md` excludes paediatric, pregnancy, lactation and
renal/hepatic-impaired patients from the current build. Until this module existed,
**nothing in the software enforced that exclusion.** A child's prescription was
screened against adult daily maxima and could return a confident `pass`.

That is the worst failure mode this product has, because it is silent: a `pass`
computed against an adult ceiling does not read as "we could not check this", it
reads as "this is safe".

WHAT THIS MODULE DOES
---------------------
It answers one question before any rule is allowed to produce a definitive
verdict: *is this patient inside the population the rules were written for?*

If not, the caller must not return a finding-based verdict. It returns an
explicit uncertainty state naming the reason, and routes to human review.

WHY THE BOUNDARY IS DATA, NOT CONTROL FLOW
------------------------------------------
Which characteristics trigger a refusal is a **clinical decision** (HRD-10 in
`docs/HUMAN_REQUIRED_DECISIONS.md`), and no qualified reviewer has made it. So the
default below is deliberately **over-inclusive**: it refuses on every context the
app can collect that marks a patient outside the adult-typical population. A
clinician can narrow this list without touching any verdict logic. Widening it
must never be done for convenience.

The gate is not a substitute for clinical judgement and must not be relaxed to
make a demo pass. `tests/test_population_gate.py` fails if the default is narrowed
without the test being changed alongside it, so a relaxation is a visible act.

SEVERITY OF THE CHOICE
----------------------
Over-inclusive is the safe direction: a false refusal costs a pharmacist a
review; a false pass costs a patient a dose error.
"""
from __future__ import annotations

#: The population boundary the current rules were written for.
#:
#: Every code here is one the app actually collects (see CONTEXT_CODES in
#: `packages/contracts`). A context outside this set is NOT a population marker —
#: `age_over_65`, for instance, lowers specific ceilings but is inside the adult
#: population, so refusing on it would block a routine geriatric prescription.
#:
#: PENDING CLINICAL REVIEW (HRD-10). This list is the engineering default, not an
#: approved boundary.
POPULATION_GATE_CODES: frozenset[str] = frozenset({
    # Paediatric. All four bands refuse: the engine has no weight input, so it
    # cannot compute a paediatric dose even in principle.
    "age_under_2",
    "age_under_4",
    "age_under_12",
    "age_under_16",
    "age_under_18",
    # Pregnancy and lactation: excluded by intended use.
    "pregnancy",
    "lactation",
    # Renal and hepatic impairment: the ceiling table carries a handful of
    # renal-adjusted rows, but coverage is not sufficient to claim these
    # patients are screened. Refuse rather than partially screen.
    "renal_severe",
    "renal_moderate",
    "hepatic_severe",
    "hepatic_moderate",
})

#: Human-readable reason per code, used in the refusal detail. Kept separate from
#: the code set so wording can be revised (HRD-10 approves the wording) without
#: changing which patients are gated.
_REASON = {
    "age_under_2": "a child under 2",
    "age_under_4": "a child under 4",
    "age_under_12": "a child under 12",
    "age_under_16": "a patient under 16",
    "age_under_18": "a patient under 18",
    "pregnancy": "pregnancy",
    "lactation": "lactation",
    "renal_severe": "severe renal impairment",
    "renal_moderate": "moderate renal impairment",
    "hepatic_severe": "severe hepatic impairment",
    "hepatic_moderate": "moderate hepatic impairment",
}

#: Reason token recorded on the verdict and in the audit event. Stable string:
#: dashboards and tests key on it.
REASON_TOKEN = "outside_validated_population"


def gating_contexts(contexts: dict | None) -> list[str]:
    """The declared contexts that put this patient outside the population.

    Returns a sorted list, so the same input always produces the same message and
    the same audit row. An empty list means the patient is inside the population
    *as far as the declared context tells us* — absence of a context is not
    evidence the patient is an adult, which is a separate hazard (the user may
    simply not have declared anything) and is not solved here.
    """
    if not contexts:
        return []
    return sorted(k for k, v in contexts.items() if v and k in POPULATION_GATE_CODES)


def refusal_detail(codes: list[str]) -> str:
    """The sentence shown when the gate fires.

    Deliberately states three things: which characteristic triggered it, that the
    product did not evaluate safety, and what to do instead. It never says the
    prescription is unsafe — that would be a clinical claim the gate cannot make.
    """
    named = [_REASON.get(c, c.replace("_", " ")) for c in codes]
    if len(named) == 1:
        who = named[0]
    else:
        who = ", ".join(named[:-1]) + " and " + named[-1]
    return (
        f"Not evaluated: this prescription is for {who}, which is outside the "
        "population this build is validated for. No interaction, contraindication "
        "or dose assessment has been made, so this is not a statement that the "
        "prescription is safe. A qualified pharmacist or physician must review it."
    )
