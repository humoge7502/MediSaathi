# Interoperability Strategy

**Document ID:** GP-004
**Version:** 1.0
**Status:** FHIR export mapping `IMPLEMENTED_AND_TESTED` · **every live integration is `DOCUMENTED_ONLY`**
**Date:** 2026-12-26

> **The single most important distinction in this document.** An *export mapping*
> proves the data model maps cleanly onto standard resource shapes. A *live
> integration* requires identity federation, consent, an audited gateway and a
> partner that has authorised us. The repository has the first and none of the second.

---

## 1. What exists

`apps/api/app/fhir.py` (179 lines) exports a verified prescription as a FHIR R4
`Bundle` of type `collection`, containing `MedicationRequest` resources plus a
`Provenance` resource carrying the dataset snapshot and threshold set, so an imported
record can be re-derived.

It is deliberately narrow, and its docstring says so.

### 1.1 The two laws the export enforces

| Law | Behaviour | Why |
|---|---|---|
| **Only verified fields export** | A field in the refusal or human-confirmation band never becomes a `MedicationRequest` | Exporting an unverified read into a clinical record is the same harm the gate prevents, one hop downstream |
| **A blocked prescription exports nothing** | If the confirm queue is non-empty, the function raises `ExportBlockedError`; the caller surfaces 409 rather than a partial bundle | Mirrors the plan-blocking law; a partial bundle is a clinical record that looks complete |

**The second law is the one worth preserving through any future integration work.** A
partial export is worse than no export, because a receiving system cannot tell what was
omitted.

### 1.2 What is mapped

| FHIR element | Source | Notes |
|---|---|---|
| `MedicationRequest.status` | Verdict | `active` for a pass/flagged verdict; `draft` for confirm-queue or refusal |
| `MedicationRequest.dosageInstruction.timing` | Frequency token | OD/BD/TDS/QID/HS/SOS/QWK plus TAC codes 1-0-1; **unparseable frequencies are left unmapped rather than guessed** |
| `Provenance` | Dataset snapshot + threshold set | Makes an imported record re-derivable |
| `Bundle.type` | — | `collection` |

### 1.3 What is not mapped, and why

| Resource | Status | Reason |
|---|---|---|
| `Patient` | Not exported | No identity federation; patient identity belongs to the receiving system |
| `Practitioner` | Not exported | Same |
| `MedicationStatement` | Not implemented | Requires a reconciled history the schema does not model |
| `MedicationAdministration` | Not implemented | No administration events are recorded |
| `MedicationDispense` | Not implemented | No dispensing integration |
| `Condition` | Partial | Declared contexts exist; not exported as `Condition` |
| `AllergyIntolerance` | Not implemented | No allergy model exists |
| `Encounter` | Not implemented | No encounter model |
| `AuditEvent` | Not implemented | Audit rows exist; not exported in FHIR shape |
| `Consent` | Not implemented | No consent artefact exists at all |

**Ten of fourteen target resources are absent, and the four that exist are partly
populated.** The data model supports the medication half of FHIR and almost none of the
context half.

---

## 2. Why the context half is the hard half

Exporting medications is a mapping problem. Exporting the *context* — who the patient
is, who prescribed, under what consent, in what encounter — is an identity and
authorisation problem.

| Requirement | Difficulty | Status |
|---|---|---|
| Map a medication line to `MedicationRequest` | Low | **Done** |
| Map a frequency token to `Timing` | Low | **Done** |
| Carry provenance for re-derivation | Medium | **Done** |
| Establish patient identity across systems | **High** | Not started |
| Establish practitioner identity | High | Not started |
| Carry consent as a `Consent` resource | **High** | Not started — no consent artefact exists |
| Preserve encounter context | Medium | No encounter model |
| Push to a partner in real time | Medium | Not started |
| Receive from a partner | **High** | Not started — no ingest path at all |

### 2.1 The gap nobody plans for: there is no ingest path

The export is one-directional. **Nothing in the repository consumes FHIR.** A partner
sending a `MedicationStatement` bundle has nowhere to send it.

Building ingest is materially harder than building export, because ingest means
validating untrusted structured data, resolving references that may dangle, handling
profiles the sender did not honour, and deciding what to do with a resource whose
identity cannot be resolved. Export is a serialisation; ingest is a trust boundary.

---

## 3. Country-specific integration: the architecture rule

**No national assumption may live in the global core.** Each market gets an adapter
that presents the same contract.

| Market | Programme | Status | Prerequisite |
|---|---|---|---|
| India | ABDM (Ayushman Bharat Digital Mission) | **Not integrated** | Registration, sandbox access, authorisation |
| UK | NHS interoperability (FHIR-based) | Not assessed | Registration, assurance |
| Singapore | National health IT standards | Not assessed | — |
| US | HIPAA + FHIR-based exchange | Not assessed | BAA, §520(o) analysis |
| EU | EHDS (future) + national programmes | Not assessed | MDR position first |

### 3.1 The ABDM position, stated precisely

**No ABDM integration exists, and none may be claimed.**

What that means concretely: no Health Facility Registry registration, no Health
Professional Registry registration, no sandbox credentials, no consent-manager
integration, no health-record-standards conformance validation.

An ABDM integration is not a library choice. It requires an organisation to be
registered, individuals to be registered, and the exchange to respect the consent
architecture. **None of those is an engineering task, and all of them are prerequisites
for the engineering task.**

---

## 4. Terminology strategy

| Terminology | Role | Status |
|---|---|---|
| **RxNorm** | Cross-market concept anchor | Static mapping file exists; **no live adapter** |
| **ATC** | Therapeutic class grouping | Column in the corpus |
| **SNOMED CT** | Clinical concepts, conditions | **Not licensed** — requires a member-country licence |
| **LOINC** | Observations | Not used |
| **dm+d** | UK medicinal products | Not implemented |
| **ICD-10 / ICD-11** | Condition coding | Not used — the corpus uses internal condition codes |

### 4.1 The SNOMED licensing point

SNOMED CT is not freely usable in every jurisdiction; it is licensed per member
country. A global product cannot bundle it by default. **This is a licensing question
before it is a technical one**, and it belongs in
`docs/data/DATA_LICENSING_REGISTER.md` when it becomes relevant.

### 4.2 Internal condition codes are a portability liability

The 43 condition codes in the contraindication corpus are internal. Mapping them to
SNOMED or ICD is necessary for any external exchange, and **no such mapping exists.**
Until it does, `Condition` resources cannot be produced from the corpus's own logic.

---

## 5. Webhooks and event notification

| Requirement | Status |
|---|---|
| Webhook subscription model | **Absent** |
| Signed payloads with replay protection | **Absent** |
| Retry with backoff and dead-letter | **Absent** |
| Delivery observability | **Absent** |

This is required for the Intelligence API tier and does not exist. It is Phase-3 work
and it is not architecturally difficult; it is absent because no partner has needed it.

---

## 6. Interoperability principles

| Principle | Rationale |
|---|---|
| **Export what is verified, never what is inferred** | The export law, restated |
| **A partial record is worse than no record** | Refuse rather than emit an incomplete bundle |
| **Provenance travels with the data** | An imported record must be re-derivable |
| **Country adapters, not country branches** | No `if country == "IN"` in the core |
| **Terminology is licensed, not assumed** | SNOMED, dm+d and RxNorm each have terms |
| **Ingest is a trust boundary, not a parser** | Validate, resolve, and refuse — do not coerce |
| **Never claim an integration that has not exchanged data with the partner** | The rule the operating instructions state, applied here |

---

## 7. Roadmap

| Phase | Work | Depends on |
|---|---|---|
| 1 | Keep the export law intact; add `Condition` and `AllergyIntolerance` export | Allergy model; condition mapping |
| 2 | Build the ingest path with validation and refusal semantics | Nothing external |
| 3 | Webhooks with signing, retry, dead-letter | — |
| 4 | RxNorm live adapter; dm+d adapter | Licence confirmation |
| 5 | Consent-aware exchange; `Consent` resource | Consent artefact (blocked on UD-07) |
| 6 | One national integration, in one market | Registration and authorisation |

**Phase 1 and 2 are entirely within engineering control.** Phases 4–6 are external
dependencies, and phase 5 is blocked on a governance decision that has not been made.

---

## 8. What must never be claimed

| Claim | Reality |
|---|---|
| "ABDM integrated" | No registration, no sandbox, no authorisation |
| "FHIR compliant" without qualification | An export mapping exists; conformance to a profile is not established |
| "Bidirectional interoperability" | Export only; no ingest path |
| "Integrates with major EMRs" | None |
| "Consent-aware" | No consent artefact exists |
| "SNOMED coded" | Not licensed, not used |

---

## 9. Status summary

| Element | State |
|---|---|
| FHIR export mapping | `IMPLEMENTED_AND_TESTED` |
| FHIR ingest | **Absent** |
| Resources exported | 4 of 14 (partly) |
| Live partner integrations | **0** |
| ABDM | **Not integrated** |
| Webhooks | **Absent** |
| Terminology adapters (live) | **0** |
| Consent exchange | **Absent** |

**The interoperability claim the repository can honestly make is narrow:** the
medication data model maps cleanly onto FHIR R4 resource shapes for export, and the
mapping refuses to emit unverified or partial records. That is a real and useful
property. It is not an integration, and it must not be described as one.
