#!/usr/bin/env python3
"""Release gate — the one command that answers "may this commit ship as a commercial release?"

WHY THIS EXISTS
---------------
The mandate's Phase Seven asks for a release gate: a release must fail if
required provenance is missing, or unapproved clinical rules are enabled, or a
dataset ships without permission. Two of those gates already exist as separate
tools (`tools/check_dataset_approval.py`, `tools/check_rule_registry.py`) and
two provenance checks exist as make targets. This tool composes them so an
operator runs *one* command before a release and gets one verdict with the
blockers named — instead of remembering four commands and reading four outputs.

WHAT IT FAILS ON (today)
------------------------
* **Dataset rights** — any clinical dataset not CLEARED/CLEARED_WITH_CONDITIONS
  for commercial use (7 of 8 blocked; HRD-01..09).
* **Rule approval** — any clinical rule family whose `approval_state` is not
  `approved` (all 23 are `draft`; T6 = 0; HRD-12).
* **Data manifest** — the recorded sha256 of the shipped data disagreeing with
  the bytes on disk.
* **Rule registry** — `data/rule_registry.json` stale against the shipped
  corpora or code.
* **Migrations** — a Prisma migration that drops/deletes, or a schema model no
  migration creates (the additive-only rule, checked statically here as well as
  by the bun baseline test).
* **Route guards** — a non-public `/api/**` route that does not call
  `guard()`/`guardWith()` and honour its refusal (the "forbidden patient-data
  route" question, mirrored from `tests/auth-gate.test.ts`).

WHAT IT DOES NOT REPLACE
------------------------
Suites, typecheck, lint, the auth/tenancy tests and the browser gates are CI's
job (`.github/workflows/ci.yml`) and are not re-run here — a release gate that
takes twenty minutes is a release gate nobody runs. This gate answers only the
questions CI is *deliberately* not allowed to answer with a red build: the
commercial/legal/clinical approvals that are human decisions, plus the
provenance staleness that CI does check structurally.

EXIT CODES
----------
0  every gate passes (a shippable commercial release)
1  at least one gate fails
2  the gate could not read its inputs

USAGE
-----
    python tools/release_gate.py            # human table
    python tools/release_gate.py --json     # machine-readable
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from dataclasses import asdict, dataclass, field
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
for _p in (str(ROOT / "tools"), str(ROOT)):
    if _p not in sys.path:
        sys.path.insert(0, _p)


@dataclass
class Blocking:
    ref: str
    message: str


@dataclass
class GateResult:
    gate_id: str
    question: str
    ok: bool
    detail: str
    blockers: list[Blocking] = field(default_factory=list)


# ------------------------------------------------------------------ checkers
# Each checker is a small function so a test can monkeypatch one gate without
# touching the others (and so the positive path is testable at all — today
# every real run fails on the two human gates).


def check_dataset_rights() -> GateResult:
    import check_dataset_approval as gate

    findings, code = gate.run(commercial=True)
    approval = gate._load(gate.APPROVAL)  # noqa: SLF001 — same tool's loader
    blockers: list[Blocking] = []
    for f in findings:
        if f.severity != "error":
            continue
        entry = approval.get("sources", {}).get(f.source or "", {})
        ref = entry.get("human_decision_ref") or f"dataset:{f.source or '?'}"
        blockers.append(Blocking(ref=ref, message=f"{f.code}: {f.message}"))
    detail = f"{len(blockers)} blocking finding(s) from the commercial dataset gate"
    return GateResult("dataset_rights", "May every clinical dataset ship in a commercial build?",
                      code == 0, detail, blockers)


def check_rule_approval() -> GateResult:
    import check_rule_registry as gate

    findings, code = gate.run(commercial=True)
    blockers = [Blocking(ref="HRD-12", message=f"{f.code} [{f.source}]: {f.message}")
                for f in findings if f.severity == "error"]
    detail = f"{len(blockers)} blocking finding(s) from the commercial rule-registry gate"
    return GateResult("rule_approval", "Is every clinical rule approved by a named reviewer?",
                      code == 0, detail, blockers)


def check_data_manifest() -> GateResult:
    from ml import manifest as ds_manifest

    ok, problems = ds_manifest.verify_manifest()
    blockers = [Blocking(ref="data/manifest.json", message=p) for p in problems]
    detail = "data/manifest.json matches the bytes on disk" if ok else f"{len(problems)} file(s) disagree"
    return GateResult("data_manifest", "Does data/manifest.json match the bytes on disk?",
                      ok, detail, blockers)


def check_rule_registry_derived() -> GateResult:
    import build_rule_registry as builder

    problems = builder.diff_against_file()
    blockers = [Blocking(ref="data/rule_registry.json", message=p) for p in problems]
    detail = ("data/rule_registry.json matches the shipped corpora and code" if not problems
              else f"{len(problems)} stale record(s)")
    return GateResult("rule_registry_derived",
                      "Is the rule registry derived from the shipped corpora (not typed)?",
                      not problems, detail, blockers)


def check_migrations_safe(root: Path | None = None) -> GateResult:
    """Additive-only migrations: every schema model created, nothing destructive."""
    base = root or ROOT
    schema = (base / "apps" / "web" / "prisma" / "schema.prisma").read_text(encoding="utf-8")
    models = sorted(re.findall(r"^model\s+(\w+)\s*\{", schema, re.M))
    sql_files = sorted((base / "apps" / "web" / "prisma" / "migrations").glob("*/migration.sql"))
    blockers: list[Blocking] = []
    if not sql_files:
        blockers.append(Blocking("apps/web/prisma/migrations", "no migration.sql found"))
    union = ""
    for f in sql_files:
        text = f.read_text(encoding="utf-8")
        union += text + "\n"
        for bad in ("DROP TABLE", "DELETE FROM", "TRUNCATE", "DROP COLUMN"):
            if bad.lower() in text.lower():
                blockers.append(Blocking(str(f.relative_to(base)).replace("\\", "/"),
                                         f"destructive statement: {bad}"))
    for model in models:
        if f'CREATE TABLE "{model}"' not in union:
            blockers.append(Blocking("apps/web/prisma/migrations",
                                     f"no CREATE TABLE for schema model {model}"))
    ok = not blockers
    detail = (f"{len(models)} model(s) covered by {len(sql_files)} additive migration(s)" if ok
              else f"{len(blockers)} migration problem(s)")
    return GateResult("migrations_safe",
                      "Are the Prisma migrations additive and do they create every model?",
                      ok, detail, blockers)


def check_route_guards(root: Path | None = None) -> GateResult:
    """Every non-public /api route calls guard()/guardWith() and narrows the Response."""
    base = root or ROOT
    auth_gate = (base / "apps" / "web" / "src" / "lib" / "auth-gate.ts").read_text(encoding="utf-8")
    m = re.search(r"const PUBLIC_PATHS[^=]*=\s*new Set\(\[(.*?)\]\)", auth_gate, re.S)
    public = set(re.findall(r'"([^"]+)"', m.group(1))) if m else set()
    pm = re.search(r'const AUTH_PREFIX\s*=\s*"([^"]+)"', auth_gate)
    auth_prefix = pm.group(1) if pm else "/api/auth/"
    api_dir = base / "apps" / "web" / "src" / "app" / "api"
    blockers: list[Blocking] = []
    checked = 0
    for route in sorted(api_dir.rglob("route.ts")):
        segments = list(route.relative_to(api_dir).parts[:-1])
        path = "/api" + ("/" + "/".join(segments) if segments else "")
        if path in public or path.startswith(auth_prefix) or path == "/api":
            continue
        checked += 1
        src = route.read_text(encoding="utf-8")
        calls = re.search(r"await\s+guard(?:With)?\s*\(|<guard>|\bguard\s*\(", src)
        narrows = re.search(r"isRefusal\s*\(|instanceof\s+Response", src)
        rel = str(route.relative_to(base)).replace("\\", "/")
        if not calls:
            blockers.append(Blocking(rel, f"{path}: does not call guard()"))
        elif not narrows:
            blockers.append(Blocking(rel, f"{path}: calls guard() but never narrows the Response"))
    ok = not blockers
    detail = (f"{checked} non-public route(s) guard and narrow" if ok
              else f"{len(blockers)} unguarded route(s)")
    return GateResult("route_guards",
                      "Does every non-public /api route call the guard and honour its refusal?",
                      ok, detail, blockers)


GATES = (
    ("dataset_rights", check_dataset_rights),
    ("rule_approval", check_rule_approval),
    ("data_manifest", check_data_manifest),
    ("rule_registry_derived", check_rule_registry_derived),
    ("migrations_safe", check_migrations_safe),
    ("route_guards", check_route_guards),
)


def evaluate() -> list[GateResult]:
    results: list[GateResult] = []
    for _gate_id, fn in GATES:
        results.append(fn())
    return results


def summarize(results: list[GateResult]) -> dict:
    failing = [r for r in results if not r.ok]
    refs = sorted({b.ref for r in failing for b in r.blockers})
    return {
        "decision": "SHIPPABLE" if not failing else "NOT READY",
        "gates": [{"gate_id": r.gate_id, "question": r.question, "ok": r.ok,
                   "detail": r.detail, "blockers": [asdict(b) for b in r.blockers]}
                  for r in results],
        "failing_gates": [r.gate_id for r in failing],
        "blocking_decisions": refs,
    }


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="MediSaathi release gate")
    ap.add_argument("--json", action="store_true", help="machine-readable output")
    args = ap.parse_args(argv)
    try:
        results = evaluate()
    except Exception as exc:  # an unreadable input is exit 2, not a silent pass
        print(f"[exit 2] release gate could not evaluate: {exc}", file=sys.stderr)
        return 2

    out = summarize(results)
    if args.json:
        print(json.dumps(out, indent=2, sort_keys=True))
    else:
        print(f"RELEASE GATE — {out['decision']}")
        for r in results:
            mark = "PASS" if r.ok else "FAIL"
            print(f"  [{mark}] {r.gate_id:<22} {r.question}")
            print(f"         {r.detail}")
        if out["blocking_decisions"]:
            print("blocking decisions: " + ", ".join(out["blocking_decisions"]))
    return 0 if out["decision"] == "SHIPPABLE" else 1


if __name__ == "__main__":
    raise SystemExit(main())
