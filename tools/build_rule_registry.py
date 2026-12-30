#!/usr/bin/env python3
"""Build data/rule_registry.json — the per-rule provenance registry.

WHAT THIS IS FOR
----------------
`docs/clinical/SAFETY_ENGINE_SPECIFICATION.md` §5.1: *"No per-rule unique
identifier or version — the largest gap against the rule-registry requirement."*

This tool turns that gap into a derived, checkable artefact. For every rule
family — each corpus table that produces findings and each code law that
produces findings or refusals — it writes one registry record carrying the
fields `docs/CLINICAL_RULE_APPROVAL_WORKFLOW.md` §1 requires:

    rule_id, description, source authority + citation + version + licence,
    applicable population, exclusions, required inputs, output, known
    limitations, risk classification pending review, author, reviewer,
    approval status, last review date, regression tests

plus the gap-register's rule_provenance fields (`state`, `reviewed_at`,
`approved_at`, `effective_from`, `expires_at`, `supersedes`,
`change_rationale`, `reviewer_credential`).

WHAT IT DELIBERATELY CANNOT DO
------------------------------
It cannot approve anything. Every family is written `draft` with a null
reviewer. `data/rule_approvals.json` is the human-owned overlay and is empty
because no qualified clinical reviewer exists (HRD-12). Passing tests, a clean
licence or a green CI run never change a state — the gate
(`tools/check_rule_registry.py`) refuses an `approved` state that lacks a named
reviewer, credential and dates.

DERIVED, NOT TYPED
------------------
Counts, evidence splits and corpus hashes are computed from the shipped files
on every run. `--check` rebuilds in memory and compares to the committed file,
so the registry cannot silently rot when a corpus changes.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT / "tools") not in sys.path:
    sys.path.insert(0, str(ROOT / "tools"))

import rule_registry as rr  # noqa: E402

REGISTRY_PATH = ROOT / "data" / "rule_registry.json"
APPROVALS_PATH = ROOT / "data" / "rule_approvals.json"

#: Author of every rule record today. A real name may only appear once a
#: qualified reviewer is appointed (HRD-12); engineering must not invent one.
ENGINE_AUTHOR = "engineering (corpus assembly / code law author; not a clinician)"

#: Every family record's fixed provenance fields. `reviewer_id` etc. stay null
#: on purpose — see module docstring.
_DRAFT = {
    "reviewer_id": None,
    "reviewer_credential": None,
    "approval_state": "draft",
    "reviewed_at": None,
    "approved_at": None,
    "effective_from": None,
    "expires_at": None,
    "supersedes": None,
    "author": ENGINE_AUTHOR,
}

#: Shared test references. Every path is checked to exist by the gate.
_T_POP = ["apps/api/tests/test_population_gate.py", "apps/web/tests/population-gate.test.ts"]
_T_ID = ["apps/api/tests/test_molecule_identity.py", "apps/api/tests/test_pmbjp_identity.py",
         "apps/web/tests/molecule-identity.test.ts", "apps/web/tests/pmbjp-identity.test.ts"]
_T_DDI = ["apps/api/tests/test_safety.py", "apps/api/tests/test_severity_law.py",
          "apps/api/tests/test_parity.py", "apps/web/tests/api.test.ts"]
_T_CI = ["apps/api/tests/test_safety_v2.py", "apps/api/tests/test_safety.py",
         "apps/api/tests/test_parity.py"]
_T_DOSE = ["apps/api/tests/test_dose_caps.py", "apps/api/tests/test_safety_v2.py",
           "apps/web/tests/dose-caps.test.ts"]
_T_QT = ["apps/api/tests/test_regimen.py", "apps/api/tests/test_safety.py",
         "apps/web/tests/regimen.test.ts"]
_T_SALAD = ["apps/api/tests/test_regimen.py", "apps/web/tests/regimen.test.ts"]
_T_GATE = ["apps/api/tests/test_gate.py", "apps/api/tests/test_properties.py",
           "apps/web/tests/gate.test.ts"]
_T_INTERVAL = ["apps/api/tests/test_interval_law.py", "apps/web/tests/interval.test.ts"]
_T_COMB = ["apps/api/tests/test_regimen.py", "apps/api/tests/test_safety_v2.py",
           "apps/web/tests/regimen-combination.test.ts"]
_T_REGIMEN = ["apps/api/tests/test_regimen.py", "apps/api/tests/test_regimen_combination.py",
              "apps/web/tests/regimen.test.ts", "apps/web/tests/regimen-combination.test.ts"]
_T_VERDICT = ["apps/api/tests/test_safety.py", "apps/api/tests/test_safety_v2.py",
              "apps/api/tests/test_severity_law.py", "apps/api/tests/test_redteam.py",
              "apps/web/tests/api.test.ts"]
_T_CONTEXT = ["apps/api/tests/test_context_aliases.py", "apps/web/tests/context-aliases.test.ts"]

#: The corpus families' full workflow records. Derived fields (counts, hashes,
#: licences, approval status) are added by build() — never written here.
FAMILY_META: list[dict] = [
    # ------------------------------------------------------------ corpus families
    {
        "family": "FORMULARY", "source": "corpus", "title": "Identity resolution (formulary map)",
        "description": (
            "Maps a brand or product name on a prescription line to one formulary row "
            "(brand -> molecule, form, ATC). Identity is the index every finding family "
            "is keyed by; an unmatched line is queued as an unknown identity and never guessed."
        ),
        "source_authority": "Jan Aushadhi PMBJP catalogue; MediSaathi DataPack 2026-09-20",
        "source_citation": "data/brands.csv; data/sources.json#brands",
        "evidence_tier": "T3",
        "applicable_population": rr.APPLICABLE_POPULATION,
        "exclusions": [
            rr.GATE_EXCLUSION,
            "A brand string not present in the formulary resolves to nothing and enters the "
            "confirm queue; absence is never treated as a clean match.",
        ],
        "required_inputs": ["brand_text / raw_text from the prescription line"],
        "output": {"kind": "identity", "effect": (
            "resolves the line to a molecule (or queues it as UNKNOWN_IDENTITY)"
        )},
        "known_limitations": [
            "Three molecule cells name a form rather than an ingredient (TD-19); syrup rows "
            "address no rule at all.",
            "83 of 583 molecules are addressed by no finding rule; 171 brand rows therefore "
            "address nothing (TD-20).",
            "No strength validation here — a brand/strength contradiction is caught by CR-STRENGTH.",
        ],
        "risk_classification_pending_review": "high",
        "regression_tests": [*_T_ID, "apps/api/tests/test_safety.py"],
        "change_rationale": (
            "Initial registry record derived from the shipped formulary. No clinical review has "
            "occurred; the mapping law (longest brand key wins, no fuzzy core scan) is "
            "repository-derived (RES-19)."
        ),
    },
    {
        "family": "AWARE", "source": "corpus", "title": "WHO AWaRe antibiotic stewardship tag",
        "description": (
            "Carries the WHO AWaRe class (Access / Watch / Reserve) on each formulary brand so "
            "the product can surface the stewardship tag beside a medicine."
        ),
        "source_authority": "WHO AWaRe antibiotic book 2023 (ISBN 978-92-4-006238-2)",
        "source_citation": "data/brands.csv#aware_class; data/sources.json#aware",
        "evidence_tier": "T1",
        "applicable_population": rr.APPLICABLE_POPULATION,
        "exclusions": [
            rr.GATE_EXCLUSION,
            "Advisory tag only: it labels a medicine and does not by itself raise a finding.",
        ],
        "required_inputs": ["resolved formulary row"],
        "output": {"kind": "advisory_tag", "values": ["Access", "Watch", "Reserve"]},
        "known_limitations": [
            "The column is assigned to every brand row (2,836), including non-antibiotic rows; "
            "the tag is only meaningful when the medicine is an antibiotic.",
            "Licence: CC BY-NC-SA 3.0 IGO — quarantined for commercial use (HRD-05).",
        ],
        "risk_classification_pending_review": "medium",
        "regression_tests": ["apps/api/tests/test_safety.py", "apps/api/tests/test_sources_manifest.py"],
        "change_rationale": (
            "Initial registry record derived from the shipped AWaRe column. No clinical review."
        ),
    },
    {
        "family": "DDI", "source": "corpus", "title": "Drug-drug interaction pair",
        "description": (
            "A documented pairwise drug-drug interaction between two molecules. The severity "
            "band is the DDInter level mapped through the severity law (Minor->mild, "
            "Moderate->moderate, Major->severe); the finding enters the deterministic verdict."
        ),
        "source_authority": "DDInter 2.0; BMJ case reports; MediSaathi DataPack 2026-09-20",
        "source_citation": "data/interactions.csv (per-row source column); data/sources.json#interactions",
        "evidence_tier": "T1",
        "applicable_population": rr.APPLICABLE_POPULATION,
        "exclusions": [
            rr.GATE_EXCLUSION,
            "Only pairs whose two molecules are present in the formulary can fire; a molecule "
            "absent from the table has no interaction coverage (and that absence is not a "
            "clean result — coverage is disclosed separately).",
        ],
        "required_inputs": [
            "normalised molecule identity for two or more active medicines",
            "declared patient context (for the population gate)",
        ],
        "output": {"kind": "finding", "finding_type": "interaction",
                   "severities": ["mild", "moderate", "severe"]},
        "known_limitations": [
            "9,656 of 9,660 rows are DDInter-derived; 3,084 carry repository-authored mechanism "
            "text (T1 assertion + T3 explanation in one row).",
            "The DDInter->severity mapping is the repository's reading (T2).",
            "No dose, route, timing or direction dimension; no interaction coverage for "
            "molecules absent from the table.",
            "Licence: CC BY-NC-SA 4.0 — quarantined for commercial use (HRD-02).",
        ],
        "risk_classification_pending_review": "high",
        "regression_tests": _T_DDI,
        "change_rationale": (
            "Initial registry record derived from the shipped interaction corpus. No clinical review."
        ),
    },
    {
        "family": "CI", "source": "corpus", "title": "Contraindication (molecule x condition)",
        "description": (
            "A molecule x declared-condition contraindication (absolute or relative). A matching "
            "declared context produces a contraindication finding — a hard stop in the verdict law."
        ),
        "source_authority": "DailyMed / openFDA SPL; EMC SPC; MediSaathi DataPack 2026-09-20",
        "source_citation": "data/contraindications.csv (citation tag in the note column); "
                           "data/sources.json#contraindications",
        "evidence_tier": "T1",
        "applicable_population": rr.APPLICABLE_POPULATION,
        "exclusions": [
            rr.GATE_EXCLUSION,
            "Fires only when the patient's declared context contains the matching condition code; "
            "an undeclared condition is a gap (missing context), never a negative finding.",
        ],
        "required_inputs": ["normalised molecule identity", "declared condition context code"],
        "output": {"kind": "finding", "finding_type": "contraindication",
                   "severities": ["absolute", "relative"]},
        "known_limitations": [
            "571 of 1,267 rows carry no citation tag (T5) — 45% of the table (HRD-03).",
            "Only 43 condition codes exist; no pregnancy or lactation condition code (the "
            "population gate refuses those patients instead).",
            "Mixed licence: openFDA (US Government work), EMC SPC (publisher copyright), "
            "DataPack (repo-authored) — pending legal review (HRD-03).",
        ],
        "risk_classification_pending_review": "high",
        "regression_tests": _T_CI,
        "change_rationale": (
            "Initial registry record derived from the shipped contraindication corpus. No clinical review."
        ),
    },
    {
        "family": "DOSE", "source": "corpus", "title": "Daily-dose ceiling",
        "description": (
            "A per-molecule maximum daily dose (mg/day), with an optional self-care advisory cap "
            "and declared-context ceilings (e.g. age over 65, renal/hepatic impairment) that lower "
            "it. Consumed by the aggregate dose rule (CR-DOSE-AGG)."
        ),
        "source_authority": "FDA labels; EMC SPC — repo-authored compilation",
        "source_citation": "data/reference/dose_caps.csv; data/sources.json#dose_caps",
        "evidence_tier": "T1",
        "applicable_population": rr.APPLICABLE_POPULATION,
        "exclusions": [
            rr.GATE_EXCLUSION,
            "Rows whose basis is not a ceiling (weight-based, level-guided, supervised, "
            "indication-dependent, maintenance, salt-specific, qt-risk, otc-vs-prescription, "
            "non-ceiling) are advisory only and never change the verdict.",
            "Combination products contribute nothing to the aggregate because per-component "
            "strengths are not in the formulary (warned, not guessed).",
        ],
        "required_inputs": ["per-line strength, dose and frequency", "declared patient context"],
        "output": {"kind": "rule_table", "unit": "mg/day",
                   "verdict_effect": "hazard + confirm queue above 1.5x the ceiling"},
        "known_limitations": [
            "Adult oral ceilings; no weight-based dosing and no renal/hepatic adjustment beyond "
            "four contextual rows.",
            "27 rows are marked adjudicated with no named adjudicator (HRD-12).",
            "Licence: repo-authored compilation over public label text — pending (HRD-04).",
        ],
        "risk_classification_pending_review": "high",
        "regression_tests": _T_DOSE,
        "change_rationale": (
            "Initial registry record derived from the shipped dose-cap table. No clinical review."
        ),
    },
    {
        "family": "QT", "source": "corpus", "title": "QT-prolonging molecule (reference table)",
        "description": (
            "Reference list of molecules with a CredibleMeds category-equivalent QT signal. The "
            "in-plane >=3 QT stack rule (CR-COMB-QT) fires from the engine's MOLECULE_GROUPS "
            "tuple; this table records the category for each molecule."
        ),
        "source_authority": "CredibleMeds QTdrugs lists (category-equivalent)",
        "source_citation": "data/reference/qt_prolonging.csv; data/sources.json#qt",
        "evidence_tier": "T3",
        "applicable_population": rr.APPLICABLE_POPULATION,
        "exclusions": [rr.GATE_EXCLUSION,
                       "Only the Known band is intended to fire the stack rule."],
        "required_inputs": ["resolved molecule identity"],
        "output": {"kind": "rule_table", "values": ["Known", "Possible", "Conditional"]},
        "known_limitations": [
            "47 table rows vs 27 molecules in the engine's in-plane group; the table is "
            "reference data, not the list the engine reads.",
            "Category-equivalent compilation, not a redistributed CredibleMeds list.",
            "Licence: CredibleMeds production licence required — quarantined (HRD-06).",
        ],
        "risk_classification_pending_review": "high",
        "regression_tests": _T_QT,
        "change_rationale": (
            "Initial registry record derived from the shipped QT reference table. No clinical review."
        ),
    },
    {
        "family": "SALAD", "source": "corpus", "title": "Look-alike / sound-alike confusable pair",
        "description": (
            "A confusable name pair (look-alike / sound-alike) used by the regimen corpus "
            "builder to sample fragile reads and by the identity-fragility experiments. The "
            "running product code does not yet read this table."
        ),
        "source_authority": "FDA Name Differentiation / ISMP Confused Drug Names (pattern-level, "
                            "paraphrased); in-repo edit-distance expansion",
        "source_citation": "data/reference/salad_confusables.csv; data/sources.json#salad",
        "evidence_tier": "T1",
        "applicable_population": rr.APPLICABLE_POPULATION,
        "exclusions": [rr.GATE_EXCLUSION,
                       "Not consumed by the engine in this build — a finding cannot fire from it."],
        "required_inputs": ["two brand or molecule names"],
        "output": {"kind": "rule_table", "values": ["fda_ismp_curated", "generic_level",
                                                     "in_formulary", "edit_distance"]},
        "known_limitations": [
            "196 of 318 rows are FDA/ISMP-derived; 122 are repo-derived (separable by column).",
            "Consumed by corpus generation only, not by the product rule path.",
            "Licence: ISMP publisher copyright + repo-derived — pending (HRD-08).",
        ],
        "risk_classification_pending_review": "medium",
        "regression_tests": _T_SALAD,
        "change_rationale": (
            "Initial registry record derived from the shipped confusables table. No clinical review."
        ),
    },
    # ------------------------------------------------------------ code families
    {
        "family": "GATE-POP", "source": "code", "title": "Population gate (hazard H-09)",
        "description": (
            "Refuses a definitive verdict before any finding rule when the declared patient "
            "context places the patient outside the validated adult population. Routes to human "
            "review with an explicit uncertainty state (refusal_reason outside_validated_population)."
        ),
        "source_authority": "MediSaathi repository (engineering default boundary)",
        "source_citation": "apps/api/app/safety/population.py; apps/web/src/lib/safety/population.ts; "
                           "docs/clinical/INTENDED_USE.md",
        "evidence_tier": "T3",
        "applicable_population": "Boundary definition itself.",
        "exclusions": ["Context codes not in the gate set (e.g. age_over_65) are inside the adult "
                       "population and do not trigger a refusal."],
        "required_inputs": ["declared patient context codes"],
        "output": {"kind": "refusal", "verdict_kind": "refused",
                   "refusal_reason": "outside_validated_population"},
        "known_limitations": [
            "Boundary is an over-inclusive engineering default, NOT clinically approved (HRD-10).",
            "An absent context is not evidence of an adult patient.",
            "Both tiers must stay equal; parity is asserted by tests.",
        ],
        "risk_classification_pending_review": "high",
        "regression_tests": _T_POP,
        "change_rationale": "Initial registry record of the implemented H-09 gate. No clinical review.",
    },
    {
        "family": "GATE-CONF", "source": "code", "title": "Confidence gate and fusion law",
        "description": (
            "Per-field three-band routing (refused / confirm / auto) from reading confidence "
            "fused with formulary resolvability under a versioned threshold set; a field below "
            "the gate enters the confirm queue, and a non-empty queue blocks plan generation."
        ),
        "source_authority": "MediSaathi repository (ADR-0014 gate law)",
        "source_citation": "apps/api/app/gate.py; apps/web/src/lib/safety/gate.ts; "
                           "docs/patent/PSEUDOCODE.md",
        "evidence_tier": "T3",
        "applicable_population": rr.APPLICABLE_POPULATION,
        "exclusions": ["The refusal band consumes reading confidence only; fusion may only demote."],
        "required_inputs": ["per-field reading confidence", "formulary resolvability"],
        "output": {"kind": "routing",
                   "bands": ["refused", "confirm", "auto"],
                   "effect": "non-empty confirm queue blocks the spoken plan (409)"},
        "known_limitations": [
            "Thresholds are hand-set (v1-2026-09), calibrated on a synthetic corpus, not "
            "clinically validated.",
            "A threshold-set change is a versioned act; the default is never silently changed.",
        ],
        "risk_classification_pending_review": "high",
        "regression_tests": _T_GATE,
        "change_rationale": "Initial registry record of the gate law. No clinical review.",
    },
    {
        "family": "INTERVAL", "source": "code", "title": "Never-event dosing interval mandate",
        "description": (
            "Minimum-interval rule: a high-alert medicine read at a daily schedule when its "
            "approved formulation is labelled for interval administration blocks the plan and "
            "queues the line (e.g. oral methotrexate once-daily)."
        ),
        "source_authority": "ISMP high-alert list; approved product labels",
        "source_citation": "apps/api/app/safety/dosing.py#INTERVAL_MANDATES",
        "evidence_tier": "T1",
        "applicable_population": rr.APPLICABLE_POPULATION,
        "exclusions": [
            rr.GATE_EXCLUSION,
            "A mandate with a form filter applies only to those forms (e.g. IV/oncology "
            "methotrexate is outside the oral mandate).",
            "Rows below the strength threshold (min_mg / min_iu) do not fire.",
        ],
        "required_inputs": ["molecule", "form", "strength in mg or IU", "frequency code"],
        "output": {"kind": "hazard", "finding_type": "dose_hazard", "severity": "severe",
                   "effect": "confirm queue + plan block"},
        "known_limitations": [
            "Six mandates only; a medicine not in the table has no interval rule.",
            "Threshold and form choices are repository-authored (T3) over label statements (T1).",
        ],
        "risk_classification_pending_review": "high",
        "regression_tests": _T_INTERVAL,
        "change_rationale": "Initial registry record derived from INTERVAL_MANDATES. No clinical review.",
    },
    {
        "family": "DOSE-AGG", "source": "code", "title": "Aggregate daily-dose ceiling rule",
        "description": (
            "Sums mg/day per molecule across lines; above the ceiling warns, above 1.5x the "
            "ceiling raises a severe dose hazard and queues every contributing line."
        ),
        "source_authority": "MediSaathi repository (aggregation law over CR-DOSE)",
        "source_citation": "apps/api/app/safety/dosing.py#cap_check; apps/api/app/safety/engine.py",
        "evidence_tier": "T3",
        "applicable_population": rr.APPLICABLE_POPULATION,
        "exclusions": [
            rr.GATE_EXCLUSION,
            "Advisory-basis molecules (weight/level-guided, supervised etc.) warn, never block.",
            "Combination products contribute nothing (per-component strengths absent).",
        ],
        "required_inputs": ["per-line strength, dose, frequency", "molecule identity"],
        "output": {"kind": "hazard", "finding_type": "dose_hazard", "severity": "severe"},
        "known_limitations": [
            "No weight-based, renal or hepatic adjustment beyond the contextual rows in CR-DOSE.",
            "A line whose frequency is unreadable cannot contribute an aggregate and queues.",
        ],
        "risk_classification_pending_review": "high",
        "regression_tests": _T_DOSE,
        "change_rationale": "Initial registry record of the aggregate ceiling rule. No clinical review.",
    },
    {
        "family": "STRENGTH", "source": "code", "title": "Brand/strength contradiction guard",
        "description": (
            "A line whose stated strength contradicts the strength implied by the matched brand "
            "name (e.g. 'Thyronorm 50' read at 500 mcg) is queued for human confirmation rather "
            "than passed."
        ),
        "source_authority": "MediSaathi repository",
        "source_citation": "apps/api/app/safety/dosing.py#strength_mismatch, #brand_core_mismatch",
        "evidence_tier": "T3",
        "applicable_population": rr.APPLICABLE_POPULATION,
        "exclusions": [rr.GATE_EXCLUSION],
        "required_inputs": ["stated strength", "matched brand name"],
        "output": {"kind": "routing", "effect": "confirm queue"},
        "known_limitations": [
            "Only compares against strengths derivable from brand naming patterns.",
            "A brand whose name carries no strength is not checked.",
        ],
        "risk_classification_pending_review": "medium",
        "regression_tests": [*_T_INTERVAL, "apps/api/tests/test_dose_caps.py"],
        "change_rationale": "Initial registry record of the strength guard. No clinical review.",
    },
    {
        "family": "FREQ", "source": "code", "title": "Administration-interval (frequency) law",
        "description": (
            "One definition of what a frequency code means: doses per administration day and "
            "calendar days between administration days (e.g. 1-0-0 x 7d). An unrecognised code "
            "resolves to None and the line enters the confirm queue — the engine never invents a "
            "schedule."
        ),
        "source_authority": "MediSaathi repository",
        "source_citation": "apps/api/app/safety/frequency.py; apps/web/src/lib/safety/frequency.ts",
        "evidence_tier": "T3",
        "applicable_population": rr.APPLICABLE_POPULATION,
        "exclusions": [rr.GATE_EXCLUSION],
        "required_inputs": ["frequency text from the prescription line"],
        "output": {"kind": "routing", "effect": "parsed frequency or confirm queue"},
        "known_limitations": [
            "Indian prescription shorthand only; other conventions are unrecognised and queued.",
        ],
        "risk_classification_pending_review": "medium",
        "regression_tests": _T_INTERVAL,
        "change_rationale": "Initial registry record of the frequency law. No clinical review.",
    },
    {
        "family": "DUP-ATC", "source": "code", "title": "Duplicate active ingredient / ATC class",
        "description": (
            "Duplicate therapy detection: a shared active ingredient or ATC class across the "
            "medicine list produces a duplicate finding (structural, not sourced)."
        ),
        "source_authority": "MediSaathi repository (structural rule over CR-FORMULARY ATC codes)",
        "source_citation": "apps/api/app/safety/engine.py#find_duplicates",
        "evidence_tier": "T3",
        "applicable_population": rr.APPLICABLE_POPULATION,
        "exclusions": [rr.GATE_EXCLUSION],
        "required_inputs": ["resolved molecule and ATC code for two or more lines"],
        "output": {"kind": "finding", "finding_type": "duplicate_atc"},
        "known_limitations": [
            "ATC-class duplication is broader than ingredient duplication (same class, different "
            "molecules) and can be a false positive the reviewer must judge.",
        ],
        "risk_classification_pending_review": "medium",
        "regression_tests": ["apps/api/tests/test_safety.py", "apps/api/tests/test_regimen.py"],
        "change_rationale": "Initial registry record of the duplicate rule. No clinical review.",
    },
    {
        "family": "COMB-TRIPLE", "source": "code", "title": "Combination rule: triple whammy",
        "description": (
            "RAAS blocker + diuretic + NSAID in the active molecule set raises a severe "
            "interaction finding (acute kidney injury risk) that no pairwise row expresses."
        ),
        "source_authority": "BMJ / AKI guidance (as cited in the engine)",
        "source_citation": "apps/api/app/safety/engine.py#_combination_rules",
        "evidence_tier": "T1",
        "applicable_population": rr.APPLICABLE_POPULATION,
        "exclusions": [rr.GATE_EXCLUSION],
        "required_inputs": ["active molecule set"],
        "output": {"kind": "finding", "finding_type": "interaction", "severity": "severe"},
        "known_limitations": ["Class membership tuples are repository-authored (T3)."],
        "risk_classification_pending_review": "high",
        "regression_tests": _T_COMB,
        "change_rationale": "Initial registry record of the combination rule. No clinical review.",
    },
    {
        "family": "COMB-QT", "source": "code", "title": "Combination rule: QT stack (>=3)",
        "description": (
            "Three or more QT-prolonging medicines in the active set raise a severe interaction "
            "finding (torsades risk)."
        ),
        "source_authority": "CredibleMeds (as cited in the engine)",
        "source_citation": "apps/api/app/safety/engine.py#MOLECULE_GROUPS.qt_prolonging",
        "evidence_tier": "T3",
        "applicable_population": rr.APPLICABLE_POPULATION,
        "exclusions": [rr.GATE_EXCLUSION],
        "required_inputs": ["active molecule set"],
        "output": {"kind": "finding", "finding_type": "interaction", "severity": "severe"},
        "known_limitations": [
            "The in-plane tuple holds 27 molecules; one is a Conditional-band molecule kept "
            "because the pre-expansion plane screened it (documented T3 judgement).",
            "Licence: CredibleMeds production licence required — quarantined (HRD-06).",
        ],
        "risk_classification_pending_review": "high",
        "regression_tests": _T_QT + _T_COMB,
        "change_rationale": "Initial registry record of the QT stack rule. No clinical review.",
    },
    {
        "family": "COMB-SEROTONIN", "source": "code", "title": "Combination rule: serotonin stack",
        "description": (
            "An SSRI plus two or more serotonergic agents raises a severe interaction finding "
            "(serotonin syndrome risk)."
        ),
        "source_authority": "FDA (as cited in the engine)",
        "source_citation": "apps/api/app/safety/engine.py#_combination_rules",
        "evidence_tier": "T1",
        "applicable_population": rr.APPLICABLE_POPULATION,
        "exclusions": [rr.GATE_EXCLUSION],
        "required_inputs": ["active molecule set"],
        "output": {"kind": "finding", "finding_type": "interaction", "severity": "severe"},
        "known_limitations": ["Class membership tuples are repository-authored (T3)."],
        "risk_classification_pending_review": "high",
        "regression_tests": _T_COMB,
        "change_rationale": "Initial registry record of the combination rule. No clinical review.",
    },
    {
        "family": "COMB-BLEED", "source": "code", "title": "Combination rule: bleeding stack",
        "description": (
            "An antithrombotic + SSRI + NSAID in the active set raises a severe interaction "
            "finding (compounded GI bleeding risk)."
        ),
        "source_authority": "BMJ (as cited in the engine)",
        "source_citation": "apps/api/app/safety/engine.py#_combination_rules",
        "evidence_tier": "T1",
        "applicable_population": rr.APPLICABLE_POPULATION,
        "exclusions": [rr.GATE_EXCLUSION],
        "required_inputs": ["active molecule set"],
        "output": {"kind": "finding", "finding_type": "interaction", "severity": "severe"},
        "known_limitations": ["Class membership tuples are repository-authored (T3)."],
        "risk_classification_pending_review": "high",
        "regression_tests": _T_COMB,
        "change_rationale": "Initial registry record of the combination rule. No clinical review.",
    },
    {
        "family": "VERDICT", "source": "code", "title": "Verdict assembly and severity law",
        "description": (
            "First-match-wins decision order over the population gate, refusal band, confirm "
            "queue and findings (contraindication > severe interaction > duplicate > moderate "
            "interaction > pass); a non-empty confirm queue blocks the spoken plan."
        ),
        "source_authority": "MediSaathi repository",
        "source_citation": "apps/api/app/verdict.py; packages/contracts/medisaathi_contracts/models.py",
        "evidence_tier": "T3",
        "applicable_population": rr.APPLICABLE_POPULATION,
        "exclusions": [rr.GATE_EXCLUSION],
        "required_inputs": ["SafetyReport", "confirm queue", "declared context"],
        "output": {"kind": "verdict", "kinds": ["pass", "interaction", "contraindication",
                                                 "duplicate_atc", "confirm_queue", "refused"]},
        "known_limitations": [
            "Verdicts are informational; no clinical validation exists (T6 = 0).",
            "The spoken plan is never produced for an unverified field.",
        ],
        "risk_classification_pending_review": "high",
        "regression_tests": _T_VERDICT,
        "change_rationale": "Initial registry record of verdict assembly. No clinical review.",
    },
    {
        "family": "REGIMEN-COMPOSE", "source": "code", "title": "Regimen state composition",
        "description": (
            "Screens a new prescription against the union of the incoming prescription and the "
            "medicines already active on the patient; findings that exist only because two "
            "artifacts were composed carry a crossing flag."
        ),
        "source_authority": "MediSaathi repository",
        "source_citation": "apps/api/app/safety/regimen.py; apps/web/src/lib/safety/regimen.ts",
        "evidence_tier": "T3",
        "applicable_population": rr.APPLICABLE_POPULATION,
        "exclusions": [rr.GATE_EXCLUSION],
        "required_inputs": ["incoming prescription fields", "active regimen medicines", "as_of_day"],
        "output": {"kind": "finding", "effect": "crossing-flagged findings and verdict"},
        "known_limitations": [
            "Regimen state depends on confirmed prior entries; an unconfirmed prior plan does not "
            "enter the active set.",
        ],
        "risk_classification_pending_review": "high",
        "regression_tests": _T_REGIMEN,
        "change_rationale": "Initial registry record of regimen composition. No clinical review.",
    },
    {
        "family": "REGIMEN-FRAGILITY", "source": "code", "title": "Verdict-level fragility gate",
        "description": (
            "Enumerates verdict worlds over each field's identity distribution; a nominal verdict "
            "is withheld and queued when the mass of reads that would flip it exceeds the "
            "fragility threshold (default 0.05)."
        ),
        "source_authority": "MediSaathi repository",
        "source_citation": "apps/api/app/safety/regimen.py#DEFAULT_FRAGILITY_THRESHOLD",
        "evidence_tier": "T3",
        "applicable_population": rr.APPLICABLE_POPULATION,
        "exclusions": [rr.GATE_EXCLUSION],
        "required_inputs": ["identity distribution per field", "candidate verdicts"],
        "output": {"kind": "routing", "effect": "confirm queue when fragility > threshold"},
        "known_limitations": [
            "Threshold and similarity floor are repository-chosen constants, not clinical values.",
            "World enumeration is pruned by mass and capped (MAX_WORLDS); never sampled.",
        ],
        "risk_classification_pending_review": "medium",
        "regression_tests": _T_REGIMEN,
        "change_rationale": "Initial registry record of the fragility gate. No clinical review.",
    },
    {
        "family": "CONTEXT", "source": "code", "title": "Declared context vocabulary validation",
        "description": (
            "Only vocabulary codes from packages/contracts (CONTEXT_CODES) are accepted; unknown "
            "keys are dropped rather than guessed about, and a missing required context is a gap, "
            "not a negative finding."
        ),
        "source_authority": "MediSaathi repository",
        "source_citation": "apps/api/app/safety/engine.py#validate_context; packages/contracts",
        "evidence_tier": "T3",
        "applicable_population": rr.APPLICABLE_POPULATION,
        "exclusions": [rr.GATE_EXCLUSION],
        "required_inputs": ["declared context dictionary"],
        "output": {"kind": "validation", "effect": "filtered context"},
        "known_limitations": ["A context the user did not declare cannot be inferred."],
        "risk_classification_pending_review": "medium",
        "regression_tests": _T_CONTEXT,
        "change_rationale": "Initial registry record of context validation. No clinical review.",
    },
    {
        "family": "IDENTITY-LAW", "source": "code", "title": "Identity resolution law",
        "description": (
            "Resolution law over CR-FORMULARY: longest matching brand key wins, case- and "
            "whitespace-folded, with no fuzzy core scan; a line that does not match resolves to "
            "nothing and is queued (RES-19)."
        ),
        "source_authority": "MediSaathi repository",
        "source_citation": "apps/api/app/safety/engine.py#normalize; apps/web/src/lib/safety/engine.ts",
        "evidence_tier": "T3",
        "applicable_population": rr.APPLICABLE_POPULATION,
        "exclusions": [rr.GATE_EXCLUSION],
        "required_inputs": ["brand text"],
        "output": {"kind": "identity", "effect": "formulary row or unknown-identity queue item"},
        "known_limitations": [
            "With the full catalogue the fuzzy scan misresolved 575 of 1,909 ambiguous cores; "
            "the deterministic law is the replacement.",
        ],
        "risk_classification_pending_review": "medium",
        "regression_tests": [*_T_ID, "apps/api/tests/test_safety.py"],
        "change_rationale": "Initial registry record of the resolution law. No clinical review.",
    },
]

#: Field list the gate requires on every family record (workflow §1 + gap register
#: C-03 rule_provenance fields). Tests assert this list against the workflow doc.
REQUIRED_FIELDS = [
    "family_id", "family", "title", "version", "description",
    "source_authority", "source_citation", "source_version", "source_licence",
    "dataset_id", "dataset_approval_status",
    "evidence_tier", "evidence_split",
    "applicable_population", "exclusions", "required_inputs", "output",
    "known_limitations", "risk_classification_pending_review",
    "author", "reviewer_id", "reviewer_credential",
    "approval_state", "reviewed_at", "approved_at", "effective_from", "expires_at",
    "supersedes", "change_rationale",
    "regression_tests",
    "engine_locations", "consumed_by",
    "per_row_rule_ids", "rule_count", "rule_id_prefix",
    "corpus_path", "corpus_sha256", "rule_key_fields",
]


def _dataset_maps() -> tuple[dict, dict]:
    sources = rr.load_json(rr.DATA / "sources.json")["sources"]
    approval = rr.load_json(rr.DATA / "dataset_approval.json")["sources"]
    return sources, approval


def _build_family(meta: dict, sources: dict, approval: dict) -> dict:
    fam = meta["family"]
    fid = rr.family_id(fam)
    spec = rr.CORPUS_FAMILIES.get(fam)
    rows = rr.rows_for(fam, {"source": meta["source"]})
    record = dict(meta)
    record["family_id"] = fid
    record["version"] = "1"
    record["rule_id_prefix"] = fid + "-"
    record["per_row_rule_ids"] = True
    record["rule_count"] = len(rows)
    record.update(_DRAFT)

    if meta["source"] == "corpus":
        spec = rr.CORPUS_FAMILIES[fam]
        ds = spec["dataset_id"]
        src = sources.get(ds, {})
        appr = approval.get(ds, {})
        record["dataset_id"] = ds
        record["dataset_approval_status"] = appr.get("approval_status")
        record["source_licence"] = src.get("licence", "")
        record["source_version"] = f"snapshot 2026-09-20 ({src.get('retrieved', 'n/a')})"
        record["corpus_path"] = spec["path"]
        record["corpus_sha256"] = rr.corpus_sha256(fam)
        record["rule_key_fields"] = spec["key_fields"]
        record["evidence_split"] = rr.corpus_stats(fam)
        record["consumed_by"] = spec["consumed_by"]
        record["engine_locations"] = {
            k: v for k, v in spec["consumed_by"].items() if v
        }
    else:
        record["dataset_id"] = None
        record["dataset_approval_status"] = None
        record["source_licence"] = "MIT (repository code); no dataset dependency"
        record["source_version"] = "repository HEAD"
        record["corpus_path"] = None
        record["corpus_sha256"] = None
        record["rule_key_fields"] = ["key"]
        record["evidence_split"] = {"rule_count": len(rows)}
        record["consumed_by"] = {
            "api": "apps/api/app", "web": "apps/web/src/lib/safety",
        }
        record["engine_locations"] = {
            "api": "apps/api/app", "web": "apps/web/src/lib/safety",
        }
    for f in REQUIRED_FIELDS:
        if f not in record:
            raise KeyError(f"{fam}: missing required field {f!r}")
    return record


def _apply_approvals(families: list[dict], approvals: dict) -> tuple[int, int]:
    """Apply the human-owned approval overlay to a family list.

    Returns (approved_rules, t6_approved_rules). Only an explicit overlay entry
    can move a rule out of `draft`; a family id entry applies to the whole
    family, a per-row rule id approves just that row (counted, never promoting
    the family's own tier).
    """
    by_id = {f["family_id"]: f for f in families}
    override_keys = (
        "approval_state", "reviewer_id", "reviewer_credential", "reviewed_at",
        "approved_at", "effective_from", "expires_at", "supersedes", "change_rationale",
    )
    approved_rules = 0
    t6_rules = 0
    for entry in approvals.get("approvals", []) or []:
        rid = entry.get("rule_id")
        state = entry.get("approval_state") or entry.get("state")
        if rid in by_id:
            fam = by_id[rid]
            for k in override_keys:
                if k in entry:
                    fam[k] = entry[k]
            if state == "approved":
                fam["evidence_tier"] = "T6"
                approved_rules += fam["rule_count"]
                t6_rules += fam["rule_count"]
            continue
        # per-row entry: resolve against the family's rows and count the rule
        for fam in families:
            if not rid or not rid.startswith(fam["rule_id_prefix"]):
                continue
            ids = {r["rule_id"] for r in rr.rows_for(fam["family"], {"source": fam["source"]})}
            if rid in ids and state == "approved":
                approved_rules += 1
                t6_rules += 1
            break
    return approved_rules, t6_rules


def build() -> dict:
    """Return the full registry object (deterministic; no timestamp)."""
    sources, approval = _dataset_maps()
    families = [_build_family(m, sources, approval) for m in FAMILY_META]

    fam_ids = [f["family_id"] for f in families]
    if len(set(fam_ids)) != len(fam_ids):
        raise ValueError("duplicate family_id in registry")

    corpus_rules = sum(f["rule_count"] for f in families if f["source"] == "corpus")
    code_rules = sum(f["rule_count"] for f in families if f["source"] == "code")
    total = corpus_rules + code_rules
    # Every row ID must be unique within its family; assert here so the builder
    # cannot emit a registry whose IDs collide (a hash prefix collision would be
    # a real identity failure, not a cosmetic one).
    for f in families:
        rows = rr.rows_for(f["family"], {"source": f["source"]})
        ids = [r["rule_id"] for r in rows]
        if len(ids) != len(set(ids)):
            raise ValueError(f"rule_id collision inside family {f['family_id']}")

    approvals = rr.load_approvals() if APPROVALS_PATH.exists() else {"approvals": []}
    approved_rules, t6_rules = _apply_approvals(families, approvals)
    states = {s: 0 for s in rr.STATE_VOCABULARY}
    for f in families:
        states[f["approval_state"]] = states.get(f["approval_state"], 0) + 1

    return {
        "manifest_version": rr.REGISTRY_SCHEMA,
        "registry_id": "medisaathi-clinical-rule-registry",
        "registry_version": "1.0",
        "generated_by": "tools/build_rule_registry.py",
        "snapshot": "2026-09-20",
        "approval_overlay": "data/rule_approvals.json",
        "state_vocabulary": list(rr.STATE_VOCABULARY),
        "evidence_tiers": rr.EVIDENCE_TIERS,
        "rule_id_law": {
            "family": "CR-<FAMILY>",
            "row": "CR-<FAMILY>-<sha256(family + 0x1f + key)[:10]>",
            "key_normalisation": "trim, case-fold, collapse inner whitespace; unordered pairs sorted",
        },
        "policy": {
            "approval": (
                "Every rule starts draft. Only a named, qualified clinical reviewer may move a "
                "rule to approved, with reviewer_id, reviewer_credential, approved_at, "
                "effective_from and expires_at recorded. No reviewer has been appointed (HRD-12) "
                "and no rule is approved."
            ),
            "derived": (
                "Counts, splits and hashes are computed from the shipped files; the gate "
                "recomputes them and fails on drift."
            ),
            "no_implied_approval": (
                "A passing test suite, a cleared dataset licence or a green CI run never changes "
                "an approval_state."
            ),
        },
        "summary": {
            "families": len(families),
            "corpus_families": sum(1 for f in families if f["source"] == "corpus"),
            "code_families": sum(1 for f in families if f["source"] == "code"),
            "corpus_rules": corpus_rules,
            "code_rules": code_rules,
            "total_rules": total,
            "family_states": states,
            "approved_families": states.get("approved", 0),
            "approved_rules": approved_rules,
            "t6_approved_rules": t6_rules,
        },
        "families": families,
    }


def _serialise(obj: dict) -> str:
    return json.dumps(obj, indent=2, ensure_ascii=False) + "\n"


def write(path: Path = REGISTRY_PATH) -> dict:
    reg = build()
    path.write_text(_serialise(reg), encoding="utf-8", newline="\n")
    return reg


def diff_against_file() -> list[str]:
    """Return problems if the committed registry is stale vs the computed one."""
    problems: list[str] = []
    if not REGISTRY_PATH.exists():
        return ["data/rule_registry.json is missing — run tools/build_rule_registry.py"]
    on_disk = rr.load_json(REGISTRY_PATH)
    computed = build()
    if on_disk == computed:
        return []
    disk_fams = {f["family_id"]: f for f in on_disk.get("families", [])}
    comp_fams = {f["family_id"]: f for f in computed["families"]}
    for fid in sorted(set(comp_fams) | set(disk_fams)):
        if fid not in disk_fams:
            problems.append(f"{fid}: missing from data/rule_registry.json")
        elif fid not in comp_fams:
            problems.append(f"{fid}: in registry but no longer defined")
        elif disk_fams[fid] != comp_fams[fid]:
            for k in sorted(set(disk_fams[fid]) | set(comp_fams[fid])):
                if disk_fams[fid].get(k) != comp_fams[fid].get(k):
                    problems.append(f"{fid}.{k}: registry disagrees with the shipped corpus/code")
    if on_disk.get("summary") != computed["summary"]:
        problems.append("summary block disagrees with the recomputed registry")
    if not problems:
        problems.append("registry differs from the rebuilt object")
    return problems


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Build or check data/rule_registry.json")
    ap.add_argument("--check", action="store_true",
                    help="compare the committed registry with a fresh build; exit 1 on drift")
    ap.add_argument("--json", action="store_true", help="print the summary as JSON")
    args = ap.parse_args(argv)

    if args.check:
        problems = diff_against_file()
        if problems:
            for p in problems:
                print(f"STALE: {p}")
            print("rule registry is stale — run: python tools/build_rule_registry.py")
            return 1
        print("rule registry OK: committed data/rule_registry.json matches the shipped corpora")
        return 0

    reg = write()
    if args.json:
        print(json.dumps(reg["summary"], indent=2, sort_keys=True))
    else:
        s = reg["summary"]
        print(f"rule registry written: {s['families']} families "
              f"({s['corpus_families']} corpus, {s['code_families']} code), "
              f"{s['total_rules']} rules ({s['corpus_rules']} corpus, {s['code_rules']} code)")
        print(f"approval states: {s['family_states']}; approved rules: "
              f"{s['approved_rules']}, T6 approved rules: {s['t6_approved_rules']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
