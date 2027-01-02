# CLINICAL_RULE_APPROVAL_WORKFLOW — how a rule becomes approved (and why none is yet)

**Document ID:** CLIN-RULE-001
**Version:** 1.0
**Date:** 2026-12-27
**Status:** workflow defined; **no reviewer exists, no rule is approved (T6 = 0)**

> This is a workflow a qualified clinical lead could use. It deliberately contains
> no reviewer name, qualification, signature or approval record — those must be
> supplied by a real named person, and none has been appointed (**HRD-12**).

---

## 1. What every clinical rule record must carry

A rule is **not eligible for approval** unless all of the following are present
and traceable to a versioned artefact:

| Field | Meaning |
|---|---|
| Rule ID | stable identifier |
| Description | what the rule asserts |
| Source and source version | citation (document, section, date/version) or tier marker if repository-derived |
| Applicable population | who it applies to |
| Exclusions | who it does not apply to |
| Required inputs | e.g. declared context, dose, age |
| Output | finding severity / verdict effect |
| Known limitations | gaps, e.g. no weight input |
| Risk classification pending review | draft severity for the reviewer |
| Author | who wrote it |
| Reviewer | named, qualified — **must not be filled in by engineering** |
| Approval status | one of: DRAFT / UNDER_REVIEW / APPROVED / REJECTED / WITHDRAWN |
| Last review date | when signed |
| Regression tests | test ids that pin the behaviour |

## 2. Evidence tiers — approval does not promote evidence

Every rule is labelled with one of the six tiers in
`docs/CLINICAL_DATA_PROVENANCE.md`:

1. independently sourced clinical evidence · 2. manufacturer documentation ·
3. repository-derived logic · 4. synthetic test assumption · 5. unverified
hypothesis · 6. clinician-approved.

Only a **named qualified reviewer** may move a rule to tier 6 (APPROVED). A rule
may not be described as "validated" or "approved" on the strength of passing
tests — tests show the code matches the intent, not that the intent is clinically
correct.

## 3. The workflow

1. **Author** records the rule with every field above and marks it `DRAFT`.
2. **Data provenance gate** — `tools/check_dataset_approval.py` confirms the
   underlying dataset is approved for the intended use; otherwise quarantine.
3. **Clinical review** — a qualified clinician reviews source, population,
   exclusions and limitations; may approve, reject or amend.
4. **Signature** — the reviewer records name, qualification and date against the
   rule; the status becomes `APPROVED`.
5. **Regression tests** — the rule is pinned by tests; a change to it requires
   re-review (see `docs/CLINICAL_CHANGE_CONTROL.md`).
6. **Withdrawal** — a rule may be withdrawn by the same authority.

## 4. Current state (measured)

- Rule registry: **exists** — `data/rule_registry.json`: 23 families, 17,300 per-rule ids, every rule `draft`; the human-owned approval overlay `data/rule_approvals.json` is empty (`docs/CLINICAL_RULE_REGISTRY.md`). `approval_state` per family is validated by `tools/check_rule_registry.py` (no approved state without a named reviewer, credential and dates).
- Clinician-approved rules: **0** (T6 = 0).
- Qualified reviewer appointed: **no**.
- `docs/clinical/CLINICAL_EVIDENCE_REGISTER.md` lists the evidence that exists;
  none of it carries a clinical approval.

Closing **HRD-12** (appointing a qualified reviewer and defining the signature)
is a precondition for this workflow ever being exercised.
