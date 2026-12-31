# GITHUB GOVERNANCE — what is in the repository, and what is still a setting

**Document ID:** GOV-GH-001
**Date:** 2026-12-31 (tracker P11-3 / P11-4)
**Status:** repository **files** implemented and covered by a test; GitHub
**settings** are **not applied** — changing them needs repository
authorisation and is a human decision (tracker P11-3).

> Passing CI proves the repository's own checks are green. It is not a
> compliance certification and it does not mean this project is ready for an
> external pilot — see `docs/RELEASE_READINESS.md` (NOT READY FOR EXTERNAL
> PILOT).

## 1. What is in the repository (files, applied)

| Governance file | Path | What it does |
|---|---|---|
| CI pipeline | `.github/workflows/ci.yml` | secret scan · API (pytest, lint, parity, claims gates) · web (typecheck, lint, `bun test`, parity, claims gate, build) · browser e2e (Playwright, xvfb) · container smoke · dependency review on PRs |
| Pull-request template | `.github/PULL_REQUEST_TEMPLATE.md` | states what changed, which laws it touches, and the required evidence |
| Issue templates | `.github/ISSUE_TEMPLATE/bug_report.md`, `safety_security.md` | bug report; safety/security report (points at `SECURITY.md`) |
| Code owners | `.github/CODEOWNERS` | default review request to the repository owner (`@humoge7502`); path-specific owners are added when a second maintainer exists |
| Dependency updates | `.github/dependabot.yml` | weekly Dependabot PRs for GitHub Actions, pip (`apps/api`), bun (`apps/web`) and both Dockerfiles — Dependabot opens PRs; it cannot merge, and every PR runs the same CI |
| Security policy | `SECURITY.md` | what holds data, auth model, how to report a vulnerability, what is out of scope (no bug bounty, no certification claim) |
| Code of conduct | `CODE_OF_CONDUCT.md` | short project-specific statement (not claimed to be a published model text) |
| Contributing | `CONTRIBUTING.md` | setup, gates, PR rules |
| Changelog | `CHANGELOG.md` | newest section first; every gate-bearing change states the measured gates |
| Release gate | `docs/RELEASE_GATE.md`, `tools/release_gate.py` | one command that composes dataset-rights + rule-approval + provenance gates; prints NOT READY today by design |
| Documented-count gate | `tools/check_claims.py` | every documented test count is re-derived from a real run |

The governance files themselves are pinned by
`apps/api/tests/test_governance_files.py` (files exist, Dependabot covers the
four ecosystems, CODEOWNERS names the owner, required check names in this
document exist in `ci.yml`).

## 2. Recommended GitHub settings (NOT applied — P11-3)

These are repository settings on github.com; the mandate forbids changing them
without access and explicit authorisation. Recommended values:

| Setting | Recommended |
|---|---|
| Branch protection on `main` | require a pull request, require the checks named below, no force-push, no direct push, dismiss stale reviews on new commits |
| Required checks (from `ci.yml` job names) | `secret scan`, `api (python)`, `web (next.js)`, `web e2e (playwright)`, `container tier (compose build + smoke)`, `dependency review (PRs)` |
| Code-owner review | optional today (one owner); make it required once a second maintainer is added |
| Secret scanning + push protection | on |
| Dependabot alerts / security updates | on (the `dependabot.yml` file schedules updates; the alerts switch is a setting) |
| Private vulnerability reporting | on, matching `SECURITY.md` |
| Merge policy | squash merge, delete head branch after merge |

## 3. Release tagging and changelog process

- **No release tags exist yet.** A tag is a human action, not automated here.
- When a release happens: `python tools/release_gate.py` must pass (today it
  prints **NOT READY** by design — 7 datasets blocked, 23 rule families `draft`,
  T6 = 0); then tag `vMAJOR.MINOR.PATCH` on the merge commit, with the
  `CHANGELOG.md` section that describes it. Pre-release tags use
  `vX.Y.Z-rc.N`.
- Every change that states a test count must keep `tools/check_claims.py`
  green (CI runs it for both tiers).

## 4. What a human still has to do

1. Apply the settings in §2 (needs admin authorisation).
2. Decide the first release tag and when the release gate's human blockers
   (HRD-01..09 licences, HRD-12 clinical reviewer, HRD-13 regulatory) close.
3. Add path-specific CODEOWNERS once there is more than one maintainer.
