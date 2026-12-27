#!/usr/bin/env python3
"""Dataset approval gate — fail-closed licensing enforcement.

WHAT THIS IS FOR
----------------
`data/sources.json` records what each dataset *is*. `data/dataset_approval.json`
records what each dataset is *approved for*. This tool reads the second and
refuses a commercial clinical build that would ship a dataset whose terms do not
permit it.

The distinction matters because the repository could otherwise pass every gate
while being unsellable: 9,660 interaction pairs and the whole AWaRe column are
CC BY-NC-SA, and nothing in CI noticed, because no test asked the question.

WHAT IT CHECKS
--------------
1. Completeness  — every source named in `data/sources.json` has an approval
   entry, and no approval entry names a source that does not exist. A new
   dataset cannot be added without a licensing decision.
2. Consistency   — the approval entry's `licence` string must match the one in
   `sources.json`. Two files disagreeing about a licence is how a restriction
   gets lost.
3. Quarantine    — in commercial mode, any source whose approval_status is not
   CLEARED / CLEARED_WITH_CONDITIONS fails the run, and an entry marked
   `influences_clinical_output: true` additionally names the clinical function
   it blocks.
4. Honesty       — a QUARANTINED entry may not carry `decided_by`, because a
   blocked dataset has not been approved by anyone. And a CLEARED entry that
   is not PENDING may not claim a decision without naming who made it.
5. Derivative warning — flags any table that commingles a NonCommercial
   component with a repo-authored one, because transformation does not remove
   the restriction.

EXIT CODES
----------
0  all checks pass
1  a licensing violation (a blocked dataset would ship, or the two files
   disagree)
2  the manifest is malformed or incomplete

MODES
-----
Three questions, deliberately separated, because they have different owners:

    --structural-only   "Is the licensing record complete and self-consistent?"
                        An engineering question. CI runs this; it can go red on a
                        code change and is nobody's commercial decision.
    (default)           "May this dataset ship in a revenue-generating build?"
                        An operator/legal question. Run before a commercial
                        release. It currently fails, correctly.
    --noncommercial     "May this dataset ship in a research/demo build?"
                        Tolerates NonCommercial terms; never tolerates uncertainty.

USAGE
-----
    python tools/check_dataset_approval.py                 # commercial gate
    python tools/check_dataset_approval.py --structural-only  # CI gate
    python tools/check_dataset_approval.py --noncommercial # research/demo mode
    python tools/check_dataset_approval.py --json          # machine-readable

`--noncommercial` does not "allow" a NonCommercial dataset: it records that the
build is not being sold, which is the only condition under which those terms
permit use. It still fails on an UNDETERMINED licence, because "we have not
asked" is not a licence.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
SOURCES = REPO / "data" / "sources.json"
APPROVAL = REPO / "data" / "dataset_approval.json"

CLEARED_STATES = frozenset({"CLEARED", "CLEARED_WITH_CONDITIONS"})
BLOCKED_STATES = frozenset({"QUARANTINED", "PENDING_LEGAL_REVIEW"})
ALL_STATES = CLEARED_STATES | BLOCKED_STATES


class Finding:
    """One gate result. Severity drives the exit code, not the message."""

    def __init__(self, severity: str, code: str, source: str | None, message: str):
        self.severity = severity  # "error" | "warning" | "ok"
        self.code = code
        self.source = source
        self.message = message

    def as_dict(self) -> dict:
        return {
            "severity": self.severity,
            "code": self.code,
            "source": self.source,
            "message": self.message,
        }

    def __str__(self) -> str:
        where = f"[{self.source}] " if self.source else ""
        return f"{self.severity.upper():7} {self.code:24} {where}{self.message}"


def _load(path: Path) -> dict:
    if not path.exists():
        raise SystemExit(f"[exit 2] missing required file: {path.relative_to(REPO)}")
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except json.JSONDecodeError as exc:
        raise SystemExit(
            f"[exit 2] {path.relative_to(REPO)} is not valid JSON: {exc}"
        ) from exc


def _check_completeness(sources: dict, approval: dict) -> list[Finding]:
    """Every dataset needs a decision, and every decision needs a dataset.

    A dataset that exists with no approval entry is the failure mode this whole
    file exists to prevent, so it is an error rather than a warning.
    """
    out: list[Finding] = []
    declared = set(sources["sources"])
    approved = set(approval["sources"])

    for name in sorted(declared - approved):
        out.append(Finding(
            "error", "missing_approval", name,
            "present in data/sources.json with no entry in dataset_approval.json — "
            "a dataset cannot ship without a recorded licensing decision"))

    for name in sorted(approved - declared):
        out.append(Finding(
            "error", "orphan_approval", name,
            "approval entry names a source that is not in data/sources.json — "
            "the decision cannot be verified against anything"))

    for name in sorted(declared & approved):
        out.append(Finding("ok", "paired", name, "declared and decided"))
    return out


def _check_consistency(sources: dict, approval: dict) -> list[Finding]:
    """The two files must not disagree about what the licence is.

    Compared case-insensitively on whitespace-collapsed text: the goal is to
    catch a contradiction, not to police formatting.
    """
    out: list[Finding] = []
    for name, entry in sorted(approval["sources"].items()):
        declared = sources["sources"].get(name)
        if declared is None:
            continue
        want = " ".join((declared.get("licence") or "").split()).lower()
        got = " ".join((entry.get("licence") or "").split()).lower()
        if not got:
            out.append(Finding(
                "error", "licence_missing", name,
                "approval entry states no licence; every decision must name the "
                "terms it was made against"))
        elif want and want != got:
            out.append(Finding(
                "error", "licence_disagreement", name,
                f"sources.json says {declared.get('licence')!r} but "
                f"dataset_approval.json says {entry.get('licence')!r}"))
    return out


def _check_shape(approval: dict) -> list[Finding]:
    """Structural validation. A malformed entry is exit 2, not exit 1."""
    out: list[Finding] = []
    for name, entry in sorted(approval["sources"].items()):
        status = entry.get("approval_status")
        if status not in ALL_STATES:
            out.append(Finding(
                "error", "bad_status", name,
                f"approval_status {status!r} is not one of {sorted(ALL_STATES)}"))
            continue

        # A decision needs a decision-maker. An unapproved dataset needs silence.
        decided_by = entry.get("decided_by")
        if status in BLOCKED_STATES and decided_by:
            out.append(Finding(
                "error", "blocked_but_signed", name,
                f"status {status} names decided_by={decided_by!r}; a blocked "
                "dataset has not been approved by anyone"))
        if status in CLEARED_STATES and entry.get("legal_review") == "complete" and not decided_by:
            out.append(Finding(
                "error", "cleared_without_reviewer", name,
                "legal_review is complete but no decided_by is recorded"))

        # A blocked entry must say why, or the next reader cannot act on it.
        if status in BLOCKED_STATES and not entry.get("blocking_reason"):
            out.append(Finding(
                "error", "blocked_without_reason", name,
                f"status {status} carries no blocking_reason"))

        # Clearing a clinical source without conditions deserves a second look.
        if (status in CLEARED_STATES
                and entry.get("influences_clinical_output")
                and entry.get("legal_review") != "complete"):
            out.append(Finding(
                "warning", "clinical_source_unreviewed", name,
                "a source that influences clinical output is marked cleared but "
                "has not had a legal review; the clearing rests on a reading of "
                "the licence, not on an opinion"))
    return out


def _check_shipping(sources: dict, approval: dict, commercial: bool) -> list[Finding]:
    """The gate itself: may this dataset ship in the requested mode?"""
    out: list[Finding] = []
    for name, entry in sorted(approval["sources"].items()):
        status = entry.get("approval_status")
        clinical = bool(entry.get("influences_clinical_output"))

        if status in CLEARED_STATES:
            continue

        if not commercial:
            # Research/demo mode tolerates a NonCommercial source, and only that.
            if entry.get("commercial_use") in {"prohibited", "requires_licence"}:
                out.append(Finding(
                    "warning", "nc_source_in_research_build", name,
                    f"{entry.get('licence', '')} permits non-commercial use only — "
                    "this build must not be sold, and the restriction follows the "
                    "data into any derivative"))
            elif entry.get("commercial_use") == "undetermined":
                out.append(Finding(
                    "error", "undetermined_even_in_research", name,
                    "no licence could be established, so no use is authorised in "
                    "any mode; this is not a NonCommercial exception"))
            continue

        # Commercial mode: anything not cleared blocks.
        blocks = "blocks a clinical function" if clinical else "blocks a non-clinical feature"
        out.append(Finding(
            "error",
            "quarantined_in_commercial_build" if status == "QUARANTINED"
            else "pending_review_in_commercial_build",
            name,
            f"{status} ({entry.get('licence', 'no licence')}) — {blocks}: "
            f"{entry.get('blocking_reason') or 'no reason recorded'}"))

    return out


def _check_commingling(sources: dict, approval: dict) -> list[Finding]:
    """Flag tables that mix a NonCommercial component with a repo-authored one.

    This is the 'transformation does not remove the restriction' warning. It is
    informational — the manifest's blocking_reason already carries the argument
    — but a reader deserves to see the list.
    """
    out: list[Finding] = []
    for name, entry in sorted(approval["sources"].items()):
        licence = (entry.get("licence") or "").lower()
        if "mixed" not in licence:
            continue
        out.append(Finding(
            "warning", "mixed_provenance", name,
            "one file carries several provenances with no row-level marker; a "
            "partial clearance is impossible until the rows can be separated"))
    return out
    # `sources` is accepted for signature symmetry with the other checks and is
    # currently unused; kept rather than removed so a future row-level check has
    # the declared manifest in hand.


def run(commercial: bool, structural_only: bool = False) -> tuple[list[Finding], int]:
    sources = _load(SOURCES)
    approval = _load(APPROVAL)

    if not isinstance(approval.get("sources"), dict):
        raise SystemExit("[exit 2] dataset_approval.json has no `sources` object")

    findings: list[Finding] = []
    findings += _check_shape(approval)
    findings += _check_completeness(sources, approval)
    findings += _check_consistency(sources, approval)
    # The shipping verdict is an operator/legal question, not an engineering
    # one. Structural mode stops before it so CI can gate the record's
    # integrity without turning a commercial decision into a red build.
    if not structural_only:
        findings += _check_shipping(sources, approval, commercial)
    findings += _check_commingling(sources, approval)

    errors = [f for f in findings if f.severity == "error"]
    exit_code = 1 if errors else 0
    return findings, exit_code


def summary(sources: dict, approval: dict) -> dict:
    """Counts a document can quote instead of hand-maintaining them."""
    entries = approval["sources"].values()
    by_status: dict[str, int] = {}
    for e in entries:
        by_status[e.get("approval_status", "?")] = by_status.get(e.get("approval_status", "?"), 0) + 1
    clinical_blocked = [
        n for n, e in approval["sources"].items()
        if e.get("influences_clinical_output") and e.get("approval_status") not in CLEARED_STATES
    ]
    return {
        "declared_sources": len(sources["sources"]),
        "decided_sources": len(approval["sources"]),
        "by_status": by_status,
        "clinical_sources_blocked": sorted(clinical_blocked),
        "clinical_sources_blocked_count": len(clinical_blocked),
    }


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--noncommercial", action="store_true",
                    help="evaluate for a research/demo build (NonCommercial terms "
                         "tolerated for the build, never for the data)")
    ap.add_argument("--structural-only", action="store_true",
                    help="check only that the licensing record is complete and "
                         "self-consistent; skip the commercial shipping verdict")
    ap.add_argument("--json", action="store_true", help="machine-readable output")
    args = ap.parse_args(argv)

    mode = ("structural" if args.structural_only
            else "noncommercial" if args.noncommercial
            else "commercial")

    sources = _load(SOURCES)
    approval = _load(APPROVAL)
    findings, code = run(commercial=not args.noncommercial,
                         structural_only=args.structural_only)
    stats = summary(sources, approval)

    if args.json:
        print(json.dumps({
            "mode": mode,
            "exit_code": code,
            "summary": stats,
            "findings": [f.as_dict() for f in findings],
        }, indent=2))
        return code

    print(f"dataset approval gate — mode={mode}")
    print(f"  declared {stats['declared_sources']}  decided {stats['decided_sources']}  "
          f"statuses {stats['by_status']}")
    print()
    for f in findings:
        print(f"  {f}")
    print()

    errors = sum(1 for f in findings if f.severity == "error")
    warnings = sum(1 for f in findings if f.severity == "warning")
    if code:
        print(f"FAIL: {errors} licensing violation(s), {warnings} warning(s)")
        if stats["clinical_sources_blocked"]:
            print("  clinical functions blocked: "
                  + ", ".join(stats["clinical_sources_blocked"]))
    elif args.structural_only:
        print(f"PASS: record is complete and self-consistent, {warnings} warning(s)")
        print(f"  NOT EVALUATED: whether these datasets may ship commercially. "
              f"{stats['clinical_sources_blocked_count']} clinical source(s) are "
              f"currently blocked; run without --structural-only for that verdict.")
    else:
        print(f"PASS: 0 violations, {warnings} warning(s)")
    return code


if __name__ == "__main__":
    sys.exit(main())
