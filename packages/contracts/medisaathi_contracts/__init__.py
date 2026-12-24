"""MediSaathi typed contracts."""
from medisaathi_contracts.models import (  # noqa: F401
    AudioSegment,
    AudioSegmentKind,
    ConfirmItem,
    ContraindicationFinding,
    DoseRuleFinding,
    DuplicateFinding,
    Envelope,
    ExtractionField,
    ExtractionResult,
    FieldSource,
    GateFieldDecision,
    GateMetadata,
    InteractionFinding,
    LiveExtraction,
    LiveLine,
    NormalizedMedication,
    PlanSlot,
    PrescriptionState,
    PriceReport,
    PriceRow,
    PriceSummary,
    ProvenanceEntry,
    QueueItem,
    QueueItemState,
    QueueTransition,
    SafetyReport,
    Severity,
    SpokenPlan,
    Verdict,
    VerdictKind,
)

__version__ = "0.3.0"

# Patient-context codes the deterministic contraindication engine understands.
# The product contract: context is DECLARED by the user, never inferred by a model.
# Expanded 2026-09-18 from the FDA-label-derived snapshot (728 rules): every
# condition_code present in data/contraindications.csv must be declarable,
# otherwise validate_context() would silently drop the rule.
# Union-merged 2026-09-20 with MediSaathi_DataPack (2836 brands / 9673 pairs /
# 1272 rules, 43 condition codes): pack-only codes activated so the new rules
# fire instead of staying dormant. Aliases kept (g6pd_deficiency +
# glucose_6_pd_deficiency, long_qt_history + qt_prolongation_history,
# alcohol + alcohol_use_disorder) because rules use exact codes.
CONTEXT_CODES = (
    "pregnancy",
    "active_bleeding",
    "age_under_2",
    "age_under_4",
    "age_under_12",
    "age_under_16",
    "age_under_18",
    "age_over_65",
    "peptic_ulcer",
    "asthma_aspirin_sensitive",
    "renal_severe",
    "renal_moderate",
    "hepatic_severe",
    "hepatic_moderate",
    "hyperkalemia",
    "hypokalemia",
    "hypoglycemia_unaware",
    "iodinated_contrast_48h",
    "myasthenia_gravis",
    "heart_failure",
    "hf_refduced",
    "heart_block",
    "epilepsy",
    "hypersensitivity",
    "lactation",
    "qt_prolongation_history",
    "long_qt_history",
    "alcohol",
    "alcohol_use_disorder",
    "grapefruit",
    "hypothyroid_uncontrolled",
    "thyroid_disease",
    "glucose_6_pd_deficiency",
    "g6pd_deficiency",
    "diabetes_insipidus",
    "diabetes",
    "pheochromocytoma",
    "porphyria",
    "glaucoma",
    "bph",
    "bradycardia",
    "gout",
    "osteoporosis",
)

# ---------------------------------------------------------------- context aliases
#
# Two findings, both measured against data/contraindications.csv on 2026-12-24.
#
# 1. EQUIVALENCE. The union merge kept two spellings for one clinical state, with
#    the note "Aliases kept ... because rules use exact codes". That preserved
#    every rule, but left the MATCHING layer with no equivalence: a declared
#    context reached only the spelling it happened to use. The split is large —
#    qt_prolongation_history holds 57 molecules and long_qt_history 42, with only
#    15 in common — so a patient who declared one spelling was screened against
#    roughly half the table. Sotalol, erythromycin, haloperidol and chloroquine
#    sit only under long_qt_history; abiraterone, crizotinib, dasatinib and
#    doxorubicin only under qt_prolongation_history. A missing contraindication
#    is the one failure mode this product may not have.
#
# 2. IMPLICATION, one-directional and NOT symmetric. alcohol_use_disorder carries
#    higher-severity rules than alcohol: metronidazole and tinidazole are
#    `absolute` there and only `relative` under alcohol. Treating the pair as
#    equivalent would upgrade a moderate finding to severe for anyone who simply
#    reports drinking, which is a false positive in the place where a spurious
#    severe alert does the most damage. A person with alcohol use disorder does
#    drink alcohol, so the implication runs one way only.
#
# heart_failure and hf_refduced are deliberately absent: reduced ejection fraction
# is a subset of heart failure, not another name for it. Collapsing them would
# fire 70 heart-failure rules on a patient who declared only reduced EF.
CONTEXT_EQUIVALENTS: tuple[tuple[str, str], ...] = (
    ("qt_prolongation_history", "long_qt_history"),
    ("g6pd_deficiency", "glucose_6_pd_deficiency"),
)

#: Declaring the key satisfies the value; the reverse does not hold.
CONTEXT_IMPLIES: tuple[tuple[str, str], ...] = (
    ("alcohol_use_disorder", "alcohol"),
)


def _build_satisfies() -> dict[str, frozenset[str]]:
    """code -> every rule code a patient who declares `code` satisfies.

    Each entry includes its own code, so a lookup never needs a special case for
    a code that carries no alias.
    """
    table: dict[str, set[str]] = {}

    def _add(declared: str, satisfied: str) -> None:
        table.setdefault(declared, {declared}).add(satisfied)

    for left, right in CONTEXT_EQUIVALENTS:
        _add(left, right)
        _add(right, left)
    for declared, satisfied in CONTEXT_IMPLIES:
        _add(declared, satisfied)
    return {code: frozenset(codes) for code, codes in table.items()}


_CONTEXT_SATISFIES: dict[str, frozenset[str]] = _build_satisfies()


def context_satisfies(context: dict | None, code: str) -> bool:
    """Whether a declared context satisfies a rule keyed on `code`.

    Replaces the bare `code in context` test at every match site so the
    equivalence law lives in one place instead of being re-derived per engine.
    A falsy value is an undeclared context, never a negative finding.
    """
    if not context:
        return False
    for declared, value in context.items():
        if not value:
            continue
        if declared == code:
            return True
        if code in _CONTEXT_SATISFIES.get(declared, (declared,)):
            return True
    return False


def context_reaches(contexts: list[str] | tuple[str, ...] | None, code: str) -> bool:
    """List-shaped twin of `context_satisfies`, for the TypeScript-shaped callers."""
    for declared in contexts or ():
        if declared == code:
            return True
        if code in _CONTEXT_SATISFIES.get(declared, (declared,)):
            return True
    return False

