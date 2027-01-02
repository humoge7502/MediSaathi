# Executive Summary

**Document ID:** FIN-006
**Version:** 1.0
**Status:** `DOCUMENTED_ONLY` — a summary of what exists, with every claim graded
**Date:** 2026-12-26
**Raising:** ₹2–4 crore pre-seed (planning assumption; no round is open)

> **Label convention.** Every factual statement below carries its evidence grade
> from `docs/clinical/CLINICAL_EVIDENCE_REGISTER.md`. Nothing here is an
> unqualified claim.

---

## The company

MediSaathi is a medication-safety platform for Indian hospitals and health-tech
vendors. It converts a prescription into confirmed medication identities, screens
them for interactions, contraindications, duplicates and dose limits against a
versioned rule corpus, and records who reviewed what. `[PROPOSED — no company is incorporated]`

## The problem

Medication errors are a leading cause of avoidable harm in hospital care. In most
Indian hospitals the safety check is a pharmacist reading a prescription, with no
consistent record of what was checked. `[BUSINESS ASSUMPTION — not validated by interviews]`

The commercially underrated consequence is not the missed interaction. It is the
**absence of a defensible record** when an accreditation reviewer or a legal claim
asks what the organisation did. Hospitals buy audit trails more readily than they buy
intelligence. `[BUSINESS ASSUMPTION]`

## The product

A deterministic safety engine. The architectural law is: *the model reads, validated
rules decide, qualified professionals review.*

| Capability | Status |
|---|---|
| Interaction screening, 9,660 pairs | `IMPLEMENTED_AND_TESTED` (internal suite) |
| Contraindication screening, 1,267 rules over 43 condition codes | `IMPLEMENTED_AND_TESTED` |
| Daily dose limits, 305 molecules | `IMPLEMENTED_AND_TESTED` |
| Medication identity: brand, ingredient, salt, strength, form, route kept distinct | `IMPLEMENTED_AND_TESTED` |
| Confirm queue with human resolution and immutable history | `IMPLEMENTED_AND_TESTED` |
| Reconciliation across 9 discrepancy classes | `IMPLEMENTED_AND_TESTED` |
| Authentication enforced on every patient-data route | `IMPLEMENTED_AND_TESTED` |
| Tenant isolation at the application layer | `IMPLEMENTED_AND_TESTED` |
| Grounded copilot with citation and scope refusal | `IMPLEMENTED_AND_TESTED` |
| FHIR adapter | `IMPLEMENTED_AND_TESTED` |
| Two service tiers (Python API, TypeScript web) with a parity harness | `IMPLEMENTED_AND_TESTED` |

**Test evidence:** 518 API tests, 550 web tests, 1,068 total, all passing at the
time of writing; `tsc --noEmit` exits 0.

### What the product does not do

- No diagnosis. No prescribing. No dose recommendation. No autonomous discontinuation.
- No paediatric, pregnancy, renal or hepatic dosing (and no gate preventing a
  clinician from assuming it works for those patients — a known gap).
- No clinical validation of any kind.

## The two unknowns this round buys

This is the honest reason for the raise.

1. **The corpus licence.** The interaction corpus is CC BY-NC-SA 4.0.
   NonCommercial forbids every revenue-generating use. The company cannot lawfully
   sell today, at any price.
2. **The regulatory classification.** Nobody has determined whether advisory
   interaction and contraindication checking is a regulated device in India. The EU
   analysis suggests the answer may be a higher class than is comfortable.

A pre-seed that resolves both makes the seed fundable on a real plan. A pre-seed
that spends on features instead buys a better demo and no company.

## Why this team

`[HUMAN ACTION REQUIRED]` — there is one founder and no clinical lead. The single
most important hire is a clinical lead, because without one no rule can be signed
and no hospital will buy.

## Why now

`[BUSINESS ASSUMPTION]` — Indian hospital accreditation pressure and the
proliferation of health-tech vendors both create demand for a screening layer that
can be integrated rather than built. Neither has been validated by a customer
conversation.

## The ask

₹2–4 crore pre-seed, 24 months, allocated to: corpus licence (₹18 L), regulatory and
QMS (₹35 L), clinical capability (₹40 L), engineering (₹60 L), legal and
incorporation (₹15 L), discovery (₹12 L), founder (₹24 L), contingency and reserve
(₹96 L).

## What this document will not say

It will not claim clinical validation, regulatory approval, customers, pilots,
revenue, or certification, because none exists. It will not quote an accuracy figure,
because none has been measured. Any version of this summary that contains such a
claim has been altered and should be treated as inaccurate.
