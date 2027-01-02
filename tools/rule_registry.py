#!/usr/bin/env python3
"""Clinical rule registry — the identity law and corpus reader.

WHY THIS EXISTS
---------------
`docs/clinical/SAFETY_ENGINE_SPECIFICATION.md` §5.1 names the largest provenance
gap in this repository: **no per-rule unique identifier or version**. A rule
could not be individually versioned, activated, deactivated or rolled back, and
no clinician could sign a single rule — only a whole corpus.

This module is the *single definition* of how a rule is identified. Every rule
in a data-backed family gets a stable ID computed from its content key:

    rule_id = "CR-<FAMILY>-" + first 10 hex of sha256("<FAMILY>\\x1f<KEY>")

The key is normalised (case-folded, whitespace-collapsed; unordered pairs are
sorted) so the ID does not depend on row order, column order, CRLF vs LF, or the
platform the file was checked out on. Changing a rule's key changes its ID — a
rule that moves is a new rule, which is the behaviour a provenance record
needs.

Nothing in this module decides whether a rule is APPROVED. Every rule starts
`draft` (`data/rule_approvals.json` is the human-owned overlay, empty by
design — there is no appointed clinical reviewer, HRD-12). A record's state is
never inferred from tests passing or from a dataset being licensed.

WHAT IS A RULE FAMILY
---------------------
A family is one rule-producing mechanism with one provenance story: a corpus
table (`data/interactions.csv`), a code law (`population.py`), or a table the
engine carries as code (`INTERVAL_MANDATES`). Data-backed families compute
their counts and content hashes from the shipped bytes, not from a remembered
number (`--check` in tools/build_rule_registry.py fails on drift).

DEPENDENCIES
------------
Stdlib only for corpus reading. Code-defined families import the API tier so
the registry reads the *same* constants the engine runs (POPULATION_GATE_CODES,
INTERVAL_MANDATES, DEFAULT_THRESHOLD_SET_ID …). An import failure is an error,
never a silent skip.
"""
from __future__ import annotations

import csv
import hashlib
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
_API_DIR = ROOT / "apps" / "api"
if str(_API_DIR) not in sys.path:
    sys.path.insert(0, str(_API_DIR))

REGISTRY_SCHEMA = "medisaathi.rule-registry/1"
APPROVALS_SCHEMA = "medisaathi.rule-approvals/1"
REGISTRY_PATH = DATA / "rule_registry.json"
APPROVALS_PATH = DATA / "rule_approvals.json"

#: The approval state machine, from reports/global-platform/CLINICAL_GAP_REGISTER.md
#: (C-03). `draft` is the only state engineering may create.
STATE_VOCABULARY = ("draft", "in_review", "approved", "superseded", "expired")

#: The six evidence tiers of docs/CLINICAL_DATA_PROVENANCE.md. T6 is empty.
EVIDENCE_TIERS = {
    "T1": "independently sourced (published source states it directly)",
    "T2": "manufacturer documentation (SPC / label text, paraphrased)",
    "T3": "repository-derived logic (inference authored by the repository)",
    "T4": "synthetic test assumption (fixtures only)",
    "T5": "unverified hypothesis (no source, no test)",
    "T6": "clinician-approved (named qualified reviewer signed it) — EMPTY",
}

#: Population sentence shared by every finding family: the population gate
#: refuses out-of-population contexts before any rule runs (H-09). The boundary
#: is an engineering default pending clinical review (HRD-10).
APPLICABLE_POPULATION = (
    "Adults inside the validated adult-typical population as enforced by the "
    "population gate: no declared age under 18, pregnancy, lactation, or "
    "moderate/severe renal or hepatic impairment. The boundary is an "
    "engineering default pending clinical review (HRD-10)."
)

#: The standard exclusion every finding family inherits from the gate.
GATE_EXCLUSION = (
    "Paediatric, pregnancy, lactation and moderate/severe renal or hepatic "
    "impairment patients are refused by the population gate before any rule "
    "runs (H-09); no finding from this family applies to them."
)


# ------------------------------------------------------------------ identity law


def norm(value: str | None) -> str:
    """Normalised key part: trimmed, case-folded, inner whitespace collapsed."""
    return " ".join((value or "").strip().lower().split())


def pair_key(a: str | None, b: str | None) -> str:
    """Order-independent key for an unordered pair."""
    return "|".join(sorted((norm(a), norm(b))))


def _hash10(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()[:10]


def rule_id(family: str, key: str) -> str:
    """Stable per-rule identifier. See module docstring for the law."""
    return f"CR-{family}-{_hash10(family + chr(31) + key)}"


def family_id(family: str) -> str:
    return f"CR-{family}"


# ------------------------------------------------------------------ corpus specs

#: Every data-backed rule family: id, corpus path, dataset id in
#: data/sources.json, key fields and the kind of key.
#:
#: ``consumed_by`` records honestly where the shipped code reads the table. A
#: table the product does not read is still a rule family (its rows are
#: clinical assertions someone could approve), but claiming it drives a verdict
#: would be false.
CORPUS_FAMILIES: dict[str, dict] = {
    "FORMULARY": {
        "dataset_id": "brands",
        "path": "data/brands.csv",
        "key_kind": "single",
        "key_fields": ["brand"],
        "consumed_by": {
            "api": "apps/api/app/safety/engine.py#SafetyEngine.load",
            "web": "apps/web/src/lib/safety/dataset.ts",
        },
    },
    "AWARE": {
        "dataset_id": "aware",
        "path": "data/brands.csv#aware_class",
        "key_kind": "single",
        "key_fields": ["brand"],
        "consumed_by": {
            "api": "apps/api/app/safety/engine.py#NormalizedMedication",
            "web": "apps/web/src/lib/safety/engine.ts",
        },
    },
    "DDI": {
        "dataset_id": "interactions",
        "path": "data/interactions.csv",
        "key_kind": "pair",
        "key_fields": ["molecule_a", "molecule_b"],
        "consumed_by": {
            "api": "apps/api/app/safety/engine.py#screen_pair",
            "web": "apps/web/src/lib/safety/engine.ts",
        },
    },
    "CI": {
        "dataset_id": "contraindications",
        "path": "data/contraindications.csv",
        "key_kind": "pair",
        "key_fields": ["molecule", "condition_code"],
        "consumed_by": {
            "api": "apps/api/app/safety/engine.py#contraindications_for",
            "web": "apps/web/src/lib/safety/engine.ts",
        },
    },
    "DOSE": {
        "dataset_id": "dose_caps",
        "path": "data/reference/dose_caps.csv",
        "key_kind": "single",
        "key_fields": ["molecule"],
        "consumed_by": {
            "api": "apps/api/app/safety/dosing.py#load_dose_caps",
            "web": "apps/web/src/lib/safety/dose-caps.generated.ts",
        },
    },
    "QT": {
        "dataset_id": "qt",
        "path": "data/reference/qt_prolonging.csv",
        "key_kind": "single",
        "key_fields": ["molecule"],
        "consumed_by": {
            "api": "apps/api/app/safety/engine.py#MOLECULE_GROUPS.qt_prolonging",
            "web": "apps/web/src/lib/safety/tables.generated.ts#MOLECULE_GROUPS",
        },
    },
    "SALAD": {
        "dataset_id": "salad",
        "path": "data/reference/salad_confusables.csv",
        "key_kind": "pair",
        "key_fields": ["name_a", "name_b"],
        "consumed_by": {
            "api": "tools/build_regimen_corpus.py#_salad_pairs (corpus generation only; not read by the engine)",
            "web": None,
        },
    },
}


def _read_csv(path: str) -> list[dict]:
    with open(ROOT / path, newline="", encoding="utf-8-sig") as f:
        return list(csv.DictReader(f))


def corpus_path(family: str) -> Path:
    spec = CORPUS_FAMILIES[family]
    rel = spec["path"].split("#")[0]
    return ROOT / rel


def corpus_sha256(family: str) -> str:
    """sha256 of the file's bytes with CRLF normalised to LF.

    Normalising keeps the hash identical whether the working tree was checked out
    with LF (the .gitattributes pin) or CRLF (a Windows author without the
    filter). The bytes that matter to a rule are the LF-normalised ones.
    """
    if family not in _SHA_CACHE:
        raw = corpus_path(family).read_bytes().replace(b"\r\n", b"\n")
        _SHA_CACHE[family] = hashlib.sha256(raw).hexdigest()
    return _SHA_CACHE[family]


_CI_TAG_RE = re.compile(r"\[([^\[\]]+)\]\s*$")


def ci_evidence_tag(note: str | None) -> str:
    """The citation tag on a contraindication row, or '(none)'.

    Rows ending in `[FDA SPL:...]`, `[EMC:...]` or `[CLASS:...]` carry a source
    marker; the 571 rows with no bracketed tag are uncited (T5) — HRD-03.
    """
    m = _CI_TAG_RE.search((note or "").strip())
    if not m:
        return "(none)"
    head = m.group(1).split(":")[0].strip()
    return head if head in ("FDA SPL", "EMC", "CLASS") else "(none)"


_CORPUS_CACHE: dict[str, list[dict]] = {}
_STATS_CACHE: dict[str, dict] = {}
_SHA_CACHE: dict[str, str] = {}


def corpus_rows(family: str) -> list[dict]:
    """Every rule in a data-backed family, with its stable rule_id.

    Order is file order so the output is deterministic. Each row dict carries
    ``rule_id``, ``key`` and the row-level provenance fields that exist.
    Results are cached per process; callers receive shallow copies so a test
    cannot mutate the cache.
    """
    if family not in _CORPUS_CACHE:
        _CORPUS_CACHE[family] = _load_corpus_rows(family)
    return [dict(r) for r in _CORPUS_CACHE[family]]


def _load_corpus_rows(family: str) -> list[dict]:
    if family == "FORMULARY":
        out = []
        for r in _read_csv("data/brands.csv"):
            k = norm(r["brand"])
            out.append({
                "rule_id": rule_id(family, k), "key": k,
                "brand": r.get("brand", ""), "molecule": r.get("molecule", ""),
                "form": r.get("form", ""), "atc": r.get("atc", ""),
                "source": r.get("source", ""),
            })
        return out
    if family == "AWARE":
        out = []
        for r in _read_csv("data/brands.csv"):
            if not (r.get("aware_class") or "").strip():
                continue
            k = norm(r["brand"])
            out.append({
                "rule_id": rule_id(family, k), "key": k,
                "brand": r.get("brand", ""), "molecule": r.get("molecule", ""),
                "aware_class": r.get("aware_class", "").strip(),
            })
        return out
    if family == "DDI":
        out = []
        for r in _read_csv("data/interactions.csv"):
            k = pair_key(r["molecule_a"], r["molecule_b"])
            out.append({
                "rule_id": rule_id(family, k), "key": k,
                "molecule_a": r.get("molecule_a", ""),
                "molecule_b": r.get("molecule_b", ""),
                "severity": r.get("severity", ""),
                "source": r.get("source", ""),
            })
        return out
    if family == "CI":
        out = []
        for r in _read_csv("data/contraindications.csv"):
            k = norm(r["molecule"]) + "|" + norm(r["condition_code"])
            note = r.get("note", "")
            out.append({
                "rule_id": rule_id(family, k), "key": k,
                "molecule": r.get("molecule", ""),
                "condition_code": r.get("condition_code", ""),
                "severity": r.get("severity", ""),
                "evidence_tag": ci_evidence_tag(note),
            })
        return out
    if family == "DOSE":
        out = []
        for r in _read_csv("data/reference/dose_caps.csv"):
            k = norm(r["molecule"])
            out.append({
                "rule_id": rule_id(family, k), "key": k,
                "molecule": r.get("molecule", ""),
                "max_daily_mg": r.get("max_daily_mg", ""),
                "basis": r.get("basis", ""),
                "review_status": r.get("review_status", ""),
                "escalate": r.get("escalate", ""),
            })
        return out
    if family == "QT":
        out = []
        for r in _read_csv("data/reference/qt_prolonging.csv"):
            k = norm(r["molecule"])
            out.append({
                "rule_id": rule_id(family, k), "key": k,
                "molecule": r.get("molecule", ""),
                "category": r.get("crediblemeds_category", ""),
            })
        return out
    if family == "SALAD":
        out = []
        for r in _read_csv("data/reference/salad_confusables.csv"):
            k = pair_key(r["name_a"], r["name_b"])
            out.append({
                "rule_id": rule_id(family, k), "key": k,
                "name_a": r.get("name_a", ""), "name_b": r.get("name_b", ""),
                "type": r.get("type", ""),
                "source": r.get("source", ""),
            })
        return out
    raise KeyError(f"unknown corpus family: {family}")


def _count(rows: list[dict], field: str) -> dict:
    out: dict[str, int] = {}
    for r in rows:
        v = (r.get(field) or "").strip() or "(blank)"
        out[v] = out.get(v, 0) + 1
    return dict(sorted(out.items(), key=lambda kv: (-kv[1], kv[0])))


def corpus_stats(family: str) -> dict:
    """Measured splits per family — the numbers the provenance doc quotes.

    Derived, never typed: `tools/check_rule_registry.py` recomputes them and
    fails on drift.
    """
    if family not in _STATS_CACHE:
        _STATS_CACHE[family] = _compute_corpus_stats(family)
    return dict(_STATS_CACHE[family])


def _compute_corpus_stats(family: str) -> dict:
    rows = corpus_rows(family)
    if family == "FORMULARY":
        molecules = set()
        for r in rows:
            for m in (r["molecule"] or "").split("+"):
                if m.strip():
                    molecules.add(norm(m))
        return {"rows": len(rows), "distinct_molecules": len(molecules)}
    if family == "AWARE":
        return {"rows": len(rows), "aware_class": _count(rows, "aware_class")}
    if family == "DDI":
        source_bucket = {}
        for r in rows:
            s = r["source"]
            if s.startswith("DDInter 2.0 coverage pattern"):
                b = "DDInter coverage pattern (mechanism repo-authored)"
            elif s.startswith("DDInter"):
                b = "DDInter"
            elif s.startswith("BMJ"):
                b = "BMJ"
            elif s.startswith("Label-level"):
                b = "Label-level pharmacology"
            else:
                b = "other"
            source_bucket[b] = source_bucket.get(b, 0) + 1
        return {
            "rows": len(rows),
            "severity": _count(rows, "severity"),
            "source_bucket": dict(sorted(source_bucket.items(), key=lambda kv: (-kv[1], kv[0]))),
        }
    if family == "CI":
        return {
            "rows": len(rows),
            "severity": _count(rows, "severity"),
            "evidence_tag": _count(rows, "evidence_tag"),
        }
    if family == "DOSE":
        return {
            "rows": len(rows),
            "basis": _count(rows, "basis"),
            "review_status": _count(rows, "review_status"),
        }
    if family == "QT":
        return {"rows": len(rows), "category": _count(rows, "category")}
    if family == "SALAD":
        return {"rows": len(rows), "type": _count(rows, "type")}
    raise KeyError(family)


# ------------------------------------------------------------------ code rules
#
# Code-defined families read the constants the engine actually runs. Each
# returns a list of row dicts (possibly one) so every code rule also gets a
# stable per-rule ID and a reviewer can approve it individually.


def _api_engine():
    from app import gate
    from app.safety import (  # local import: needs app on sys.path
        dosing,
        engine,
        population,
        regimen,
    )
    return gate, dosing, population, engine, regimen


def code_rows(family: str) -> list[dict]:
    gate, dosing, population, engine, regimen = _api_engine()
    if family == "GATE-POP":
        codes = sorted(population.POPULATION_GATE_CODES)
        return [{
            "rule_id": rule_id(family, c), "key": c, "code": c,
            "reason": population._REASON.get(c, c),  # noqa: SLF001
        } for c in codes]
    if family == "GATE-CONF":
        tset = gate.get_threshold_set(gate.DEFAULT_THRESHOLD_SET_ID)
        return [{
            "rule_id": rule_id(family, tset.set_id), "key": tset.set_id,
            "threshold_set_id": tset.set_id,
            "refuse_below": tset.refuse_below,
            "confirm_below": tset.confirm_below,
            "fusion": tset.fusion.as_dict(),
            "banding": tset.banding,
        }]
    if family == "INTERVAL":
        out = []
        for m in dosing.INTERVAL_MANDATES:
            k = "|".join([
                m.molecule, str(m.min_interval_days), ",".join(m.forms) or "*",
                f"iu>={m.min_iu:g}" if m.min_iu is not None else f"mg>={m.min_mg:g}",
            ])
            out.append({
                "rule_id": rule_id(family, k), "key": k,
                "molecule": m.molecule, "min_interval_days": m.min_interval_days,
                "forms": list(m.forms), "min_mg": m.min_mg, "min_iu": m.min_iu,
                "source": m.source,
            })
        return out
    if family == "COMB-QT":
        group = list(engine.MOLECULE_GROUPS.get("qt_prolonging", ()))
        return [{
            "rule_id": rule_id(family, "qt_stack>=3"), "key": "qt_stack>=3",
            "group_size": len(group),
        }]
    if family == "REGIMEN-FRAGILITY":
        k = f"fragility_threshold={regimen.DEFAULT_FRAGILITY_THRESHOLD}"
        return [{
            "rule_id": rule_id(family, k), "key": k,
            "threshold": regimen.DEFAULT_FRAGILITY_THRESHOLD,
            "similarity": regimen.DEFAULT_SIMILARITY,
            "max_identities": regimen.DEFAULT_MAX_IDENTITIES,
            "max_worlds": regimen.MAX_WORLDS,
        }]
    # One-rule code families: the family id doubles as the rule id.
    single = {
        "COMB-TRIPLE": "raas+diuretic+nsaid",
        "COMB-SEROTONIN": "ssri+>=2 serotonergic",
        "COMB-BLEED": "antithrombotic+ssri+nsaid",
        "DOSE-AGG": "aggregate_daily_cap",
        "STRENGTH": "strength_mismatch",
        "FREQ": "frequency_law",
        "DUP-ATC": "duplicate_atc",
        "VERDICT": "verdict_assembly",
        "REGIMEN-COMPOSE": "regimen_composition",
        "CONTEXT": "declared_context_validation",
        "IDENTITY-LAW": "resolution_law",
    }
    if family in single:
        k = single[family]
        return [{"rule_id": rule_id(family, k), "key": k}]
    raise KeyError(f"unknown code family: {family}")


def rows_for(family: str, spec: dict) -> list[dict]:
    if spec.get("source") == "corpus":
        return corpus_rows(family)
    return code_rows(family)


# ------------------------------------------------------------------ files


def load_json(path: Path) -> dict:
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def load_registry() -> dict:
    return load_json(REGISTRY_PATH)


def load_approvals() -> dict:
    return load_json(APPROVALS_PATH)


def all_rule_ids_by_family() -> dict[str, set[str]]:
    reg = load_registry()
    out: dict[str, set[str]] = {}
    for fam in reg.get("families", []):
        fid = fam["family_id"]
        try:
            out[fid] = {r["rule_id"] for r in rows_for(fid, fam)}
        except Exception:
            out[fid] = set()
    out["__family_ids__"] = {f["family_id"] for f in reg.get("families", [])}
    return out


# ------------------------------------------------------------------ lookup CLI


_INHERITED_FIELDS = (
    "family_id", "title", "source_authority", "source_citation", "source_version",
    "source_licence", "dataset_id", "dataset_approval_status", "evidence_tier",
    "applicable_population", "exclusions", "required_inputs", "output",
    "known_limitations", "risk_classification_pending_review",
    "author", "reviewer_id", "reviewer_credential", "approval_state",
    "reviewed_at", "approved_at", "effective_from", "expires_at", "supersedes",
    "change_rationale", "regression_tests",
)


def lookup(rule_id: str) -> dict | None:
    """Resolve a rule_id to its full provenance record, or None.

    A family id returns the family record. A per-rule id returns the family's
    workflow fields with the row's identity and row-level details attached —
    the per-rule record a clinical reviewer would sign.
    """
    reg = load_registry()
    for fam in reg.get("families", []):
        if rule_id == fam["family_id"]:
            return fam
    for fam in reg.get("families", []):
        if rule_id.startswith(fam["rule_id_prefix"]):
            for row in rows_for(fam["family"], {"source": fam["source"]}):
                if row["rule_id"] == rule_id:
                    out = {k: fam.get(k) for k in _INHERITED_FIELDS}
                    out["rule_id"] = rule_id
                    out["row"] = row
                    return out
    return None


def main(argv: list[str] | None = None) -> int:
    import argparse

    ap = argparse.ArgumentParser(description="Clinical rule registry lookup")
    ap.add_argument("--lookup", metavar="RULE_ID", help="print one rule record as JSON")
    ap.add_argument("--families", action="store_true", help="list rule families")
    args = ap.parse_args(argv)

    if args.families:
        for fam in load_registry().get("families", []):
            print(f"{fam['family_id']:<20} {fam['rule_count']:>6}  {fam['approval_state']:<9} "
                  f"{fam['title']}")
        return 0
    if args.lookup:
        rec = lookup(args.lookup)
        if rec is None:
            print(f"unknown rule_id: {args.lookup}", file=sys.stderr)
            return 1
        print(json.dumps(rec, indent=2, ensure_ascii=False))
        return 0
    ap.print_help()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
