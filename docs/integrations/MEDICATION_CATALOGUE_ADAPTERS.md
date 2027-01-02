# Medication Catalogue Adapters

**Document ID:** INT-001
**Version:** 1.0
**Status:** Local corpus adapter `IMPLEMENTED_AND_TESTED` · external adapters `DOCUMENTED_ONLY`
**Date:** 2026-12-26

> **The design constraint.** A global medication product cannot hardcode one
> country's catalogue. Every adapter must present the same canonical identity
> contract while keeping its own terms, coverage and provenance. This document
> defines that contract and records which adapters exist.

---

## 1. The adapter contract

Every catalogue adapter implements the same six operations. An adapter that cannot
satisfy all six is not an adapter; it is a data import.

| # | Operation | Input | Output | Requirement |
|---|---|---|---|---|
| 1 | `describe()` | — | Catalogue ID, version, jurisdiction, licence, effective date | Provenance must travel with the data |
| 2 | `normalise(text)` | Free-text medicine string | Normalised token sequence | Deterministic; no I/O |
| 3 | `candidates(tokens, country)` | Normalised tokens **+ required country** | Ranked candidate identities | Country is required, not optional |
| 4 | `resolve(id)` | Catalogue identifier | Full canonical identity | Returns the typed identity, never a merged string |
| 5 | `equivalents(id)` | Catalogue identifier | Molecules considered equivalent | Empty set is a valid answer; must never invent equivalence |
| 6 | `health()` | — | Reachability + version freshness | Used by integration-health reporting |

### 1.1 Why `country` is a required parameter

Brand names are reused across markets for different products. "Crocin" in India is
paracetamol; a same-named product elsewhere may differ. If `candidates()` accepted
an optional country, every existing call site would keep compiling while silently
resolving against the wrong market — the identical failure mode that made tenant
isolation unsafe before `scopeFor()` took a required `Principal`.

**The arity break is the safety property.** This is the same pattern, applied to
geography.

---

## 2. Adapters

### 2.1 Local corpus (implemented)

| Field | Value |
|---|---|
| Catalogue ID | `local/v1` |
| Jurisdiction | India (primary) |
| Coverage | 2,836 brand rows; 583 distinct molecules post-split; 130 combination rows |
| Version | Hash-pinned in `data/manifest.json` |
| Licence | Mixed — see `docs/data/DATA_LICENSING_REGISTER.md` |
| Status | **In production use** |

**Limitations.** Single-jurisdiction. No per-entry effective dates. No change
history. Country parameter not yet enforced (see §4).

### 2.2 RxNorm

| Field | Value |
|---|---|
| Catalogue ID | `rxnorm` |
| Jurisdiction | United States |
| Coverage | Mapping table present (`data/reference/rxnorm_molecule_map.csv`) |
| Licence | US NLM terms; commercial use permitted but attribution required; **verify current terms** |
| Status | `DOCUMENTED_ONLY` — mapping exists, no live adapter |

**Why it matters.** RxNorm provides the CUIs that make cross-market identity
possible: an Indian brand and a UK brand can both map to a concept. Without a
terminology anchor, every market is an island.

### 2.3 dm+d (UK)

| Field | Value |
|---|---|
| Catalogue ID | `dmd` |
| Jurisdiction | United Kingdom |
| Coverage | **None** |
| Licence | NHS terms; requires registration and acceptance |
| Status | `DOCUMENTED_ONLY` — adapter designed, not built |

**Note.** dm+d models medicinal products and virtual products distinctly, which
maps well onto this platform's separation of formulation from ingredient. It is
the cleanest structural fit of the external catalogues.

### 2.4 India — National Drug Registry / PMBJP

| Field | Value |
| --- | --- |
| Catalogue ID | `in/pmbjp` |
| Jurisdiction | India |
| Coverage | Contributes to the 2,836 rows |
| Licence | **No explicit open licence recorded** — the largest unresolved licence question |
| Status | Data ingested; licence **unverified** |

**The blocker.** Government catalogue data is often assumed open. Here it is
recorded as `redistribution: "unverified"`, which is the honest state. Assuming
openness is how a product acquires a licence defect it cannot fix retroactively.

### 2.5 Singapore

| Field | Value |
|---|---|
| Catalogue ID | `sg/*` |
| Jurisdiction | Singapore |
| Coverage | **None** |
| Licence | To be determined |
| Status | `NOT_APPLICABLE` at this stage — market is third in sequence |

---

## 3. Mapping registry

Cross-catalogue identity requires a mapping layer, not a merge.

| From | To | Mechanism | Status |
|---|---|---|---|
| Local brand | Molecule | Direct column in `brands.csv` | Implemented |
| Molecule | RxNorm CUI | `rxnorm_molecule_map.csv` | Implemented (static) |
| Local brand | dm+d VMP | — | Not implemented |
| Molecule | ATC class | Column in `brands.csv` | Implemented |

### 3.1 Mapping is not identity

A mapping asserts "these two catalogue entries refer to the same concept". It does
**not** assert that the products are interchangeable. Two entries mapping to the
same molecule may differ in strength, form, release and indication. Equivalence is
a separate, stricter relation (`equivalents()`), and it returns an empty set far
more often than a naive implementation would.

---

## 4. Gaps that must close before a second market

| Gap | Consequence | Priority |
|---|---|---|
| `country` not a required parameter | Could resolve against the wrong market's catalogue | **Critical for internationalisation** |
| No live external adapter | Cannot serve any market outside India | High |
| No terminology anchor beyond a static RxNorm map | Cross-market identity is manual | High |
| No effective/expiry dates per entry | A withdrawn product stays resolvable | Medium |
| No change history per entry | Cannot audit why an identity changed | Medium |
| No adapter health reporting | A stale catalogue is invisible | Medium |
| PMBJP licence unverified | Cannot rely on the largest contributing source commercially | **High** |

### 4.1 The sequencing reality

The `country` requirement is the only gap that is purely engineering and entirely
within control. It should be closed **before** any external adapter is built,
because retrofitting a required parameter after five adapters exist means editing
five call sites and hoping each one chose correctly — the exact failure the pattern
is meant to prevent.

---

## 5. Adapter implementation checklist

For anyone building a new adapter:

1. Implement all six contract operations. No partial adapters.
2. `candidates()` must require `country`.
3. `describe()` must return a licence and a provenance URL; an adapter without a
   licence entry fails review.
4. `equivalents()` must default to the empty set, never to "same molecule therefore
   equivalent".
5. `health()` must report the catalogue's version date, so staleness is visible.
6. Add a fixture set and a test that proves the adapter's identity separation
   holds (strength ≠ ingredient).
7. Add a row to `docs/data/DATA_LICENSING_REGISTER.md` **before** merging.
8. Add the adapter to the mapping registry with its terminology anchor.

---

## 6. Status summary

| Item | State |
|---|---|
| Adapter contract defined | **Yes** |
| Local corpus adapter | `IMPLEMENTED_AND_TESTED` |
| RxNorm adapter | `DOCUMENTED_ONLY` |
| dm+d adapter | `DOCUMENTED_ONLY` |
| Singapore adapter | `NOT_APPLICABLE` (not yet) |
| Required `country` parameter | **Not implemented** — critical gap |
| Mapping registry | Partial |
| Adapter health reporting | **Absent** |

**No external catalogue integration is complete.** A mapping file is not an
integration, and the register records it as such.
