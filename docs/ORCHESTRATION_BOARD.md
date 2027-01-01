# AGENT ORCHESTRATION BOARD — MediSaathi lanes (control pane in the repository)

**Document ID:** OPS-ORCH-001
**Date:** 2027-01-01
**Status:** the board records work **in this repository**; it is a visibility
artifact, not evidence of quality and not a release gate.

> Who owns this? What changed? Which gate failed? What can safely merge? This
> page exists so those four questions have one answer. A card is never moved to
> **Review** or **Merged** on prose alone — evidence paths are listed per card.
> Release decision unchanged: **NOT READY FOR EXTERNAL PILOT**
> (`docs/RELEASE_READINESS.md`).

## 1. Board

| Card | Work item | State | Owner (harness) | Branch / worktree | Acceptance criteria | Merge gate | Evidence / handoff |
|---|---|---|---|---|---|---|---|
| **MS-01** | Global-platform programme (mandate, `docs/MASTER_EXECUTION_TRACKER.md`) | **Review** | Hermes session `local-ab6333…` (this lane) | `claude/medisaathi-global-platform` @ `1a0a774` · worktree `C:\Users\shubh\Medisaathi` | Every tracker row implemented or explicitly blocked; every `TESTED` row has a passing listed test; docs pass the claims gates; `docs/FINAL_DELIVERABLES.md` written; no invented clinical, legal or commercial claim | PR #1 reviewed and merged by an integrator; CI 6/6 on the head commit | `docs/FINAL_DELIVERABLES.md`; `docs/MASTER_EXECUTION_TRACKER.md`; CI run `53158480669` **success** on `1a0a774`; web 906 / 67 files / 13 673 assertions; API 686; parity 164/164 v13 |
| **MS-02** | Caregiver-code migration (tracker P3-16) | **Blocked** (parked uncommitted lane, unclaimed) | **No active session claims it** — the peer session that wrote the files is not in `state.db` | Uncommitted files in the shared worktree (`apps/web/Dockerfile`, `apps/web/prisma/schema.prisma`, `scripts/db-push.mjs`, `src/app/api/family/route.ts`, `src/app/api/family/revoke/route.ts`, `src/lib/join-code.ts`, `tests/audit-attribution.test.ts`, `tests/family.test.ts`; untracked `scripts/migrate-caregiver-codes.mjs`, `tests/caregiver-code-migration.test.ts`) | Migration script and its test pass; schema change additive; no other lane stages the files | Only the owning lane commits; other lanes never `git add` these paths | Last writes 2026-12-30 23:29–23:36 (schema.prisma touched 2027-01-01 00:36). **Next action:** the owning session commits its lane or explicitly hands it off |
| **MS-03** | Clinical, dataset-licence and regulatory decisions (HRD-01..18, UD-05) | **Blocked** (human decision) | Founder / clinician / counsel (listed per ID in `docs/HUMAN_REQUIRED_DECISIONS.md`) | n/a | Decision recorded in `docs/HUMAN_REQUIRED_DECISIONS.md`; the corresponding release gate may then pass | Release gate `dataset_rights` and `rule_approval` are the gates; they fail by design until the approvals exist | `docs/RELEASE_READINESS.md`; `docs/FINAL_DELIVERABLES.md` §F — exact next actions per ID |
| **MS-04** | GitHub repository settings (tracker P11-3) | **Blocked** (human — repository admin) | Repository admin | n/a | Branch protection, required checks, secret scanning, Dependabot alerts and private vulnerability reporting applied | n/a — settings, not code | `docs/GITHUB_GOVERNANCE.md` §2 lists the recommended settings; nothing in the repository applies them |
| **MS-05** | Infrastructure: email/SMS delivery, cross-host rate limiter, off-host encrypted backups, monitoring | **Blocked** (infrastructure owner) | Infrastructure owner | n/a | Providers provisioned; secrets recorded in `docs/ENVIRONMENT_REFERENCE.md` | n/a — deployment, not this branch | Notification outbox never sends (`docs/NOTIFICATIONS.md`); limiter is in-process; no off-host backup |
| **MS-06** | Open-PR CI failure watch (account-wide cron `b62191f70e4c`, hourly) | **Running** (monitor) | Hermes cron | n/a | Sweeps failing checks on open PRs of the account and wakes an agent to fix | n/a | `~/.hermes/scripts/watch_checks.py`; not a MediSaathi merge gate |

**State counts (2027-01-01):** Review 1 · Blocked 4 · Running 1 · Merged 0 ·
Backlog 0.

## 2. Card detail

### MS-01 — global-platform programme (Review, not merged)

```json
{
  "id": "MS-01",
  "title": "Global-platform programme (mandate)",
  "owner": "Hermes session local-ab6333… (this lane)",
  "state": "review",
  "branch": "claude/medisaathi-global-platform",
  "head": "1a0a774",
  "worktree": "C:\\Users\\shubh\\Medisaathi",
  "acceptance": [
    "tracker rows implemented or explicitly blocked",
    "every TESTED row has a passing listed test",
    "docs pass check_claims",
    "docs/FINAL_DELIVERABLES.md present",
    "no invented clinical/legal/commercial claim"
  ],
  "merge_gate": "PR #1 review by an integrator + CI 6/6 on the head commit",
  "handoff": "docs/FINAL_DELIVERABLES.md",
  "evidence": [
    "CI run 53158480669 (success, 6/6) on 1a0a774",
    "CI run 53112566450 (success, 6/6) on 0452d41",
    "CI run 53109755917 (success, 6/6) on b0dac1b",
    "API 687 passed; web 906 tests / 67 files / 13 673 assertions",
    "parity 164/164 v13"
  ]
}
```

- **Merged or pending:** PR #1 is **open and not merged**; the branch is pushed
  (`9fd1d1f..1a0a774`). The integrator merges deliberately — the lane never
  merges its own PR.
- **Release gate:** `NOT READY` — four engineering gates PASS (`data_manifest`,
  `rule_registry_derived`, `migrations_safe`, `route_guards`); `dataset_rights`
  and `rule_approval` FAIL by design. That is not a merge blocker for the
  branch and it is not a pass.

### MS-02 — caregiver-code migration (Blocked, unclaimed)

- **What is there:** uncommitted edits + two untracked files in the shared
  worktree (list in the board row). They were written 2026-12-30 23:29–23:36
  and have had no session activity in `state.db` since; the peer session that
  wrote them is no longer listed.
- **Why Blocked:** an unclaimed lane has no owner to answer "what changed?" and
  no merge gate. It must not be staged by another lane — in this shared
  worktree `git add -A` would sweep it into an unrelated commit.
- **Next action:** the owning session (or a human) claims the card, runs its
  tests, commits only these files, and opens a PR. Until then the card stays
  Blocked.
- **Evidence:** file mtimes above; `git status --porcelain` (not copied here to
  avoid stale lines).

### MS-03 / MS-04 / MS-05 — blocked rows

These are not software deficits to be coded around; they are owner-assigned
next actions recorded in `docs/FINAL_DELIVERABLES.md` §F and
`docs/HUMAN_REQUIRED_DECISIONS.md`. A test passing never advances them.

## 3. Merge gates by card

| Gate | MS-01 | MS-02 | MS-03 | MS-04 | MS-05 |
|---|---|---|---|---|---|
| CI 6/6 on head | PASS (`53158480669`, `1a0a774`) | not run (uncommitted) | n/a | n/a | n/a |
| PR review by integrator | **pending** (PR #1 open) | pending | n/a | n/a | n/a |
| Release gate | FAIL by design (`dataset_rights`, `rule_approval`) | n/a | the gate it unblocks | n/a | n/a |
| Human decision recorded | n/a | n/a | **pending** | **pending** | **pending** |

## 4. Blockers grouped by owner and unblock action

| Owner | Cards | Unblock action |
|---|---|---|
| This Hermes session (`local-ab6333…`) | MS-01 | Integrator review of PR #1; nothing further to implement in the lane |
| Unclaimed peer session | MS-02 | Owning session commits its lane (`git status` list) or hands it off in writing |
| Founder / counsel | MS-03 (HRD-01..09, 13..17) | Make the recorded decision per row in `docs/HUMAN_REQUIRED_DECISIONS.md` |
| Clinician | MS-03 (HRD-10, 11, 12, 18) | Approve the population boundary, coverage wording, rule-signing authority, role matrix |
| Repository admin | MS-04 (P11-3) | Apply the recommended GitHub settings in `docs/GITHUB_GOVERNANCE.md` §2 |
| Infrastructure owner | MS-05 | Provision email, shared limiter, off-host backup, monitoring; record secrets in `docs/ENVIRONMENT_REFERENCE.md` |

## 5. Shared workflow candidates

- The shared-worktree rules already live in the `parallel-agents-shared-repo`
  skill (never `git add -A`; stage only the lane's own paths; measure tracked
  files only because peer test files are untracked in this worktree). No new
  skill is promoted from this pass.
- The board itself is one markdown file so any lane can read it with no tooling;
  refresh it when a card changes state, not on a schedule.

## 6. How to run the next pass

1. Re-read `git status --porcelain` and `gh pr view 1` — update MS-01/MS-02 rows.
2. Check whether the unclaimed lane now has an owner in `state.db`; if yes move
   MS-02 to **Running** with that owner, if no keep **Blocked**.
3. Never move MS-03..05: only their owners can.
4. Record the pass in `CHANGELOG.md` and, if a tracker row changes, in
   `docs/MASTER_EXECUTION_TRACKER.md`.
