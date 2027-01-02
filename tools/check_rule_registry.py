#!/usr/bin/env python3
"""Clinical rule registry gate — completeness, honesty and approval enforcement.

WHAT THIS IS FOR
----------------
`data/rule_registry.json` is a derived artefact: every family record, count,
evidence split and corpus hash is built from the shipped files by
`tools/build_rule_registry.py`. This gate is the check that the artefact is
true, and the place that refuses an approval that no human made.

WHAT IT CHECKS
--------------
1. Completeness  — every family record carries every field the approval
   workflow requires (docs/CLINICAL_RULE_APPROVAL_WORKFLOW.md §1) and the
   rule_provenance fields from the gap register (C-03).
2. State honesty — approval_state is one of the five vocabulary values; a
   non-draft state requires a named reviewer and credential; an `approved`
   state requires approval + effective/expiry dates; `approved` and evidence
   tier T6 imply each other; a `draft` family carries no reviewer identity.
3. Derived truth — rule counts, evidence splits and corpus sha256 are
   recomputed from the shipped corpora and compared; regression test paths
   exist on disk; engine locations exist. A stale registry is an error, not a
   warning: it means a corpus changed without the provenance record moving.
4. Dataset linkage — every corpus family's dataset exists in both
   data/sources.json and data/dataset_approval.json, and the registry's
   licence and approval status equal the manifests' (two files disagreeing
   about a licence is how a restriction gets lost).
5. Overlay — every entry in data/rule_approvals.json has the required fields,
   a valid state, a rule_id that resolves to a family or a row, and no
   duplicate rule_id.
6. Commercial mode (default) — a release gate: refuses while any family is not
   approved or while any underlying dataset is not CLEARED. It fails today by
   design: T6 = 0 and 7 of 8 clinical datasets are blocked.

MODES
-----
    --structural-only   "Is the registry complete, derived, and honest about
                        approval state?"  Engineering question; CI runs this.
    (default)           "May these rules ship in a revenue-generating build?"
                        Fails today, correctly.
    --json              machine-readable findings
    --check             alias of --structural-only plus the staleness check
                        (the staleness check runs in both modes anyway)

EXIT CODES
----------
0  all checks pass
1  a violation (unapproved rule in commercial mode, dishonest state, stale registry)
2  malformed registry or overlay
"""
from __future__ import annotations

import argparse
import json
import sys
from dataclasses import dataclass
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT / "tools") not in sys.path:
    sys.path.insert(0, str(ROOT / "tools"))

import build_rule_registry as builder  # noqa: E402
import rule_registry as rr  # noqa: E402

#: Fields an approval overlay entry must carry (workflow §1 + C-03).
APPROVAL_ENTRY_FIELDS = (
    "rule_id", "approval_state", "reviewer_id", "reviewer_credential",
    "reviewed_at", "approved_at", "effective_from", "expires_at",
    "supersedes", "change_rationale",
)

#: Fields that must be non-empty for an entry in each non-draft state.
_STATE_REQUIREMENTS = {
    "in_review": ("reviewer_id", "reviewer_credential", "reviewed_at"),
    "approved": ("reviewer_id", "reviewer_credential", "reviewed_at", "approved_at",
                 "effective_from", "expires_at"),
    "superseded": ("reviewer_id", "reviewer_credential", "reviewed_at", "approved_at",
                   "effective_from", "expires_at"),
    "expired": ("reviewer_id", "reviewer_credential", "reviewed_at", "approved_at",
                "effective_from", "expires_at"),
}
_ROW_FIELDS = ("reviewer_id", "reviewer_credential", "reviewed_at", "approved_at",
               "effective_from", "expires_at")


@dataclass
class Finding:
    severity: str  # "error" | "warning"
    code: str
    source: str | None
    message: str

    def as_dict(self) -> dict:
        return {"severity": self.severity, "code": self.code,
                "source": self.source, "message": self.message}

    def __str__(self) -> str:
        where = f" [{self.source}]" if self.source else ""
        return f"{self.severity.upper()} {self.code}{where}: {self.message}"


def _err(code: str, message: str, source: str | None = None) -> Finding:
    return Finding("error", code, source, message)


def _path_of(location: str) -> str:
    """Strip a `#anchor` and any trailing prose from a location string."""
    return location.split("#", 1)[0].strip()


# ------------------------------------------------------------------ checks


def _check_shape(reg: dict) -> list[Finding]:
    findings: list[Finding] = []
    if reg.get("manifest_version") != rr.REGISTRY_SCHEMA:
        findings.append(_err("wrong_schema",
                             f"manifest_version is {reg.get('manifest_version')!r}, "
                             f"expected {rr.REGISTRY_SCHEMA!r}"))
    families = reg.get("families")
    if not isinstance(families, list) or not families:
        findings.append(_err("no_families", "registry has no families"))
        return findings
    seen_fam: set[str] = set()
    for fam in families:
        fid = fam.get("family_id") or "<missing>"
        if fid in seen_fam:
            findings.append(_err("duplicate_family", f"duplicate family_id {fid}", fid))
        seen_fam.add(fid)
        for field in builder.REQUIRED_FIELDS:
            if field not in fam:
                findings.append(_err("missing_field", f"missing required field {field!r}", fid))
            elif fam[field] is None and field not in (
                    "dataset_id", "dataset_approval_status", "corpus_path", "corpus_sha256",
                    "reviewer_id", "reviewer_credential", "reviewed_at", "approved_at",
                    "effective_from", "expires_at", "supersedes"):
                findings.append(_err("empty_field", f"field {field!r} is null", fid))
        if fam.get("rule_id_prefix") != f"{fid}-":
            findings.append(_err("bad_prefix",
                                 f"rule_id_prefix {fam.get('rule_id_prefix')!r} != {fid + '-'!r}", fid))
        if not isinstance(fam.get("exclusions"), list) or not fam["exclusions"]:
            findings.append(_err("no_exclusions", "exclusions must be a non-empty list", fid))
        if not isinstance(fam.get("required_inputs"), list) or not fam["required_inputs"]:
            findings.append(_err("no_inputs", "required_inputs must be a non-empty list", fid))
        if not isinstance(fam.get("known_limitations"), list) or not fam["known_limitations"]:
            findings.append(_err("no_limitations", "known_limitations must be a non-empty list", fid))
        if fam.get("risk_classification_pending_review") not in ("high", "medium", "low"):
            findings.append(_err("bad_risk", "risk_classification_pending_review must be "
                                 "high|medium|low", fid))
        if fam.get("evidence_tier") not in rr.EVIDENCE_TIERS:
            findings.append(_err("bad_tier",
                                 f"evidence_tier {fam.get('evidence_tier')!r} not in T1..T6", fid))
    return findings


def _check_states(reg: dict) -> list[Finding]:
    findings: list[Finding] = []
    for fam in reg.get("families", []):
        fid = fam.get("family_id", "<missing>")
        state = fam.get("approval_state")
        if state not in rr.STATE_VOCABULARY:
            findings.append(_err("bad_state", f"approval_state {state!r} not in vocabulary", fid))
            continue
        req = _STATE_REQUIREMENTS.get(state, ())
        for k in req:
            if not fam.get(k):
                findings.append(_err(
                    "unbacked_state",
                    f"approval_state={state!r} requires a non-empty {k!r} — a state may only "
                    "be advanced by a named reviewer", fid))
        if state == "draft":
            for k in _ROW_FIELDS:
                if fam.get(k) not in (None, ""):
                    findings.append(_err("draft_with_reviewer",
                                         f"draft family carries {k}={fam.get(k)!r}", fid))
        approved = state == "approved"
        tier6 = fam.get("evidence_tier") == "T6"
        if approved and not tier6:
            findings.append(_err("approved_not_t6",
                                 "approval_state='approved' requires evidence_tier 'T6'", fid))
        if tier6 and not approved:
            findings.append(_err("t6_not_approved",
                                 "evidence_tier 'T6' requires approval_state='approved'", fid))
    return findings


def _check_derived(reg: dict) -> list[Finding]:
    findings: list[Finding] = []
    sources = rr.load_json(rr.DATA / "sources.json")["sources"]
    approval = rr.load_json(rr.DATA / "dataset_approval.json")["sources"]

    for fam in reg.get("families", []):
        fid = fam.get("family_id", "<missing>")
        for test in fam.get("regression_tests", []):
            if not (ROOT / test).exists():
                findings.append(_err("missing_test", f"regression test path does not exist: {test}", fid))
        for loc in (fam.get("consumed_by") or {}).values():
            if loc:
                p = _path_of(loc)
                if p and not (ROOT / p).exists() and not Path(p).exists():
                    findings.append(_err("missing_location", f"consumed_by path does not exist: {p}", fid))
        for loc in (fam.get("engine_locations") or {}).values():
            if loc:
                p = _path_of(loc)
                if p and not (ROOT / p).exists() and not Path(p).exists():
                    findings.append(_err("missing_location", f"engine path does not exist: {p}", fid))

        if fam.get("source") == "corpus":
            try:
                rows = rr.corpus_rows(fam["family"])
                stats = rr.corpus_stats(fam["family"])
                sha = rr.corpus_sha256(fam["family"])
            except Exception as exc:  # malformed corpus is an error, never a skip
                findings.append(_err("corpus_unreadable", f"cannot read corpus: {exc}", fid))
                continue
            if fam.get("rule_count") != len(rows):
                findings.append(_err(
                    "stale_count",
                    f"rule_count {fam.get('rule_count')} != measured {len(rows)}", fid))
            if fam.get("evidence_split") != stats:
                findings.append(_err("stale_split", "evidence_split disagrees with the shipped "
                                     "corpus", fid))
            if fam.get("corpus_sha256") != sha:
                findings.append(_err("stale_hash", "corpus_sha256 disagrees with the shipped file", fid))
            ds = fam.get("dataset_id")
            if not ds or ds not in sources:
                findings.append(_err("unknown_dataset", f"dataset_id {ds!r} not in data/sources.json", fid))
            elif ds not in approval:
                findings.append(_err("unknown_dataset", f"dataset_id {ds!r} not in "
                                     "data/dataset_approval.json", fid))
            else:
                if fam.get("dataset_approval_status") != approval[ds].get("approval_status"):
                    findings.append(_err("stale_approval_status", "dataset_approval_status "
                                         "disagrees with data/dataset_approval.json", fid))
                if fam.get("source_licence") != sources[ds].get("licence", ""):
                    findings.append(_err("stale_licence", "source_licence disagrees with "
                                         "data/sources.json", fid))
        else:
            try:
                n = len(rr.code_rows(fam["family"]))
            except Exception as exc:
                findings.append(_err("code_unreadable", f"cannot read code rules: {exc}", fid))
                continue
            if fam.get("rule_count") != n:
                findings.append(_err("stale_count", f"rule_count {fam.get('rule_count')} != {n}", fid))
            if fam.get("dataset_id") is not None:
                findings.append(_err("code_has_dataset", "a code family must not name a dataset", fid))

    # ID uniqueness across every family (a collision would make an approval ambiguous).
    all_ids: dict[str, str] = {}
    for fam in reg.get("families", []):
        fid = fam.get("family_id", "<missing>")
        try:
            rows = rr.rows_for(fam["family"], {"source": fam["source"]})
        except Exception:
            continue
        for row in rows:
            rid = row["rule_id"]
            if rid in all_ids and all_ids[rid] != fid:
                findings.append(_err("id_collision", f"rule_id {rid} appears in {all_ids[rid]} and {fid}", fid))
            all_ids[rid] = fid

    # Staleness: the committed file must equal a fresh build.
    for problem in builder.diff_against_file():
        findings.append(_err("stale_registry", problem))
    return findings


def _check_overlay(approvals: dict, reg: dict) -> list[Finding]:
    findings: list[Finding] = []
    if approvals.get("manifest_version") != rr.APPROVALS_SCHEMA:
        findings.append(_err("wrong_overlay_schema",
                             f"overlay manifest_version is {approvals.get('manifest_version')!r}"))
    entries = approvals.get("approvals")
    if not isinstance(entries, list):
        findings.append(_err("bad_overlay", "approvals must be a list"))
        return findings
    seen: set[str] = set()
    for i, entry in enumerate(entries):
        src = entry.get("rule_id") or f"entry[{i}]"
        for field in APPROVAL_ENTRY_FIELDS:
            if field not in entry:
                findings.append(_err("overlay_missing_field", f"missing {field!r}", src))
        state = entry.get("approval_state")
        if state not in rr.STATE_VOCABULARY:
            findings.append(_err("overlay_bad_state", f"approval_state {state!r} invalid", src))
            continue
        for k in _STATE_REQUIREMENTS.get(state, ()):
            if not entry.get(k):
                findings.append(_err("overlay_unbacked_state",
                                     f"state={state!r} requires a non-empty {k!r}", src))
        rid = entry.get("rule_id")
        if rid in seen:
            findings.append(_err("overlay_duplicate", f"duplicate rule_id {rid}", rid))
        seen.add(rid)
        resolution = _resolve(rid, reg)
        if resolution is None:
            findings.append(_err("overlay_unknown_rule", f"rule_id {rid!r} resolves to no rule", rid))
    return findings


def _resolve(rule_id: str | None, reg: dict) -> dict | None:
    """Resolve a rule_id to a family, or to a row inside a family."""
    if not rule_id:
        return None
    for fam in reg.get("families", []):
        if rule_id == fam.get("family_id"):
            return {"scope": "family", "family_id": fam["family_id"]}
    for fam in reg.get("families", []):
        if rule_id.startswith(fam.get("rule_id_prefix", "")):
            try:
                rows = rr.rows_for(fam["family"], {"source": fam["source"]})
            except Exception:
                return None
            for row in rows:
                if row["rule_id"] == rule_id:
                    return {"scope": "row", "family_id": fam["family_id"], "row": row}
            return None
    return None


def _commercial_violations(reg: dict, approvals: dict) -> list[Finding]:
    """Release gate: every rule and every underlying dataset must be approved."""
    findings: list[Finding] = []
    for fam in reg.get("families", []):
        fid = fam.get("family_id", "<missing>")
        state = fam.get("approval_state")
        if state != "approved":
            findings.append(_err("rule_not_approved",
                                 f"rule family cover is {state!r}, not 'approved' — cannot ship "
                                 "a definitive finding from an unapproved rule", fid))
        ds_status = fam.get("dataset_approval_status")
        if fam.get("source") == "corpus" and ds_status not in ("CLEARED", "CLEARED_WITH_CONDITIONS"):
            findings.append(_err("dataset_not_cleared",
                                 f"underlying dataset approval_status is {ds_status!r}", fid))
    for entry in approvals.get("approvals", []) or []:
        if entry.get("approval_state") in ("expired", "superseded"):
            findings.append(_err("rule_not_approved",
                                 f"rule {entry.get('rule_id')} is {entry.get('approval_state')}",
                                 entry.get("rule_id")))
    return findings


# ------------------------------------------------------------------ runner


def run(commercial: bool, structural_only: bool = False) -> tuple[list[Finding], int]:
    try:
        reg = rr.load_registry()
    except Exception as exc:
        return [_err("registry_unreadable", f"cannot read registry: {exc}")], 2
    try:
        approvals = rr.load_approvals()
    except Exception as exc:
        return [_err("overlay_unreadable", f"cannot read approvals overlay: {exc}")], 2

    findings: list[Finding] = []
    findings += _check_shape(reg)
    findings += _check_states(reg)
    findings += _check_derived(reg)
    findings += _check_overlay(approvals, reg)
    if commercial and not structural_only:
        findings += _commercial_violations(reg, approvals)
    errors = [f for f in findings if f.severity == "error"]
    return findings, (1 if errors else 0)


def summary(reg: dict, approvals: dict) -> dict:
    return {
        "families": len(reg.get("families", [])),
        "total_rules": (reg.get("summary") or {}).get("total_rules"),
        "family_states": (reg.get("summary") or {}).get("family_states"),
        "approved_rules": (reg.get("summary") or {}).get("approved_rules"),
        "t6_approved_rules": (reg.get("summary") or {}).get("t6_approved_rules"),
        "overlay_entries": len(approvals.get("approvals", []) or []),
    }


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Clinical rule registry gate")
    ap.add_argument("--structural-only", action="store_true",
                    help="completeness/honesty/derived checks only (the CI gate)")
    ap.add_argument("--check", action="store_true",
                    help="alias of --structural-only (compatibility with build_* --check)")
    ap.add_argument("--json", action="store_true", help="machine-readable output")
    args = ap.parse_args(argv)

    structural_only = args.structural_only or args.check
    findings, code = run(commercial=not structural_only, structural_only=structural_only)

    if args.json:
        print(json.dumps({
            "mode": "structural" if structural_only else "commercial",
            "exit_code": code,
            "summary": summary(rr.load_registry(), rr.load_approvals()),
            "findings": [f.as_dict() for f in findings],
        }, indent=2, sort_keys=True))
    else:
        for f in findings:
            print(f)
        if not findings:
            mode = "structural" if structural_only else "commercial"
            print(f"rule registry {mode} gate: PASS")
        else:
            errors = sum(1 for f in findings if f.severity == "error")
            print(f"\n{errors} error(s) — "
                  f"{'structural' if structural_only else 'commercial'} gate FAILED")
    return code


if __name__ == "__main__":
    raise SystemExit(main())
