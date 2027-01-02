# Medication Identity — Specification

**Document ID:** CLIN-009
**Version:** 1.0
**Status:** Identity model `IMPLEMENTED_AND_TESTED`; external catalogue adapters `DOCUMENTED_ONLY`
**Date:** 2026-12-26

> **The one rule this document exists to enforce.** A brand name, an active
> ingredient, a salt form, a strength, a concentration and a dosage form are six
> different things. Collapsing any two of them is the defect class that produces
> wrong-medicine findings, and it is the most common shortcut in medication
> software.

---

## 1. Why identity is the foundation

Every safety decision is downstream of identity. If the engine resolves "Dolo 650"
to paracetamol, it can check paracetamol's interactions. If it resolves it to
"paracetamol 650 mg tablet" and a different product is "paracetamol 500 mg
tablet", the engine must know that the *ingredient* matches while the *strength*
does not — because a duplicate-ingredient warning applies while a
formulation-equivalence claim does not.

An engine that treats the whole string as the identity cannot make that
distinction, and will either miss duplicates or fabricate equivalence.

---

## 2. The identity model

Each medication identity is a composition of **separate, typed facts**. They are
never merged into a single canonical string.

| Concept | Definition | Example | Why it must be separate |
|---|---|---|---|
| **Brand name** | The marketed name | "Dolo" | Country- and manufacturer-specific; one brand maps to one formulation |
| **Generic name** | The non-proprietary name | "Paracetamol" | The clinical concept, independent of marketing |
| **Active ingredient** | The therapeutically active moiety | "Paracetamol" | The unit of interaction checking |
| **Salt form** | The salt or ester | "Paracetamol" (base) vs e.g. "Metoprolol succinate" vs "tartrate" | Different salts have different release and dose equivalence |
| **Strength** | Amount per dosage unit | "650 mg" | Duplicate-therapy and dose-limit input |
| **Concentration** | Amount per volume (liquids) | "120 mg/5 mL" | Not interchangeable with strength |
| **Dosage form** | Physical form | "tablet", "syrup", "injection" | Route and release implications |
| **Route** | Administration path | "oral", "IV", "topical" | Route-specific rules and equivalence |
| **Release characteristic** | Immediate vs modified | "IR", "SR", "XR" | Modified-release is not dose-interchangeable with IR |
| **Combination** | Multiple active ingredients | "Amoxicillin + Clavulanate" | Duplication must be detected across combination products |
| **Manufacturer** | Marketing authorisation holder | — | Recall and provenance |
| **Country** | Market of the brand | IN, UK, SG | The same brand name means different things in different markets |

### 2.1 The three equivalences that are not equivalences

| Statement | True? | Why |
|---|---|---|
| Same ingredient ⇒ same medicine | **No** | Strength, form and release differ |
| Same brand name ⇒ same medicine across countries | **No** | Brand names are reused for different products in different markets |
| Same strength ⇒ same dose | **No** | Different salt forms and release characteristics change exposure |

These three false equivalences are the specification's primary defence. Each has a
test.

---

## 3. Resolution pipeline

| Stage | What it does | Implemented |
|---|---|---|
| 1. Normalise | Case-fold, strip punctuation, expand common abbreviations, apply transliteration rules | **Yes** |
| 2. Candidate generation | Produce all catalogue entries matching the normalised token(s) | **Yes** |
| 3. Score | Deterministic match strength + model claim (kept separate, never summed into false precision) | **Yes** |
| 4. Gate | Below threshold or >1 non-equivalent candidate ⇒ confirm queue | **Yes** |
| 5. Confirm | Human accepts, rejects or corrects; recorded immutably | **Yes** |
| 6. Emit identity | The composed typed identity, never a merged string | **Yes** |

### 3.1 Confidence is not probability

The model's self-reported confidence is **not** a calibrated probability and is
never presented as one. It is a routing signal. Any threshold that gates on it
must be calibrated against an independent dataset and approved through clinical
governance — neither of which has happened (see
`docs/clinical/VALIDATION_MASTER_PLAN.md` Study A).

---

## 4. OCR and confusable handling

Prescription text arrives with predictable distortions. The specification requires
explicit handling rather than hoping the model copes.

| Class | Example | Handling |
|---|---|---|
| Confusable characters | `l`/`1`/`I`, `0`/`O` | Confusable table applied at normalisation |
| Common OCR errors | Character substitution, dropped spaces | Candidate generation tolerates one edit |
| Spelling variation | "Paracetmol", "Paracetamol" | Fuzzy candidate generation with a bounded distance |
| Transliteration | Devanagari/Tamil brand renderings | Slot sentences exist in the speech bench; **extraction not validated multilingually** |
| Abbreviation | "Tab", "Cap", "Syr", "BD", "TDS" | Deterministic abbreviation expansion |
| Handwriting | — | **Not supported in the validated path** |

**Any candidate produced by fuzzy matching is flagged as such** and cannot be
auto-confirmed. A fuzzy match that is presented with the same confidence as an
exact match is how a wrong medicine gets accepted.

---

## 5. Explicit unknown states

The model has three ways to say "I do not know", and no way to say "probably fine".

| State | Trigger | Downstream effect |
|---|---|---|
| `UNRESOLVED` | No candidate above floor | Plan blocked; explicit unresolved item |
| `AMBIGUOUS` | Multiple non-equivalent candidates above floor | Confirm queue with all candidates |
| `PARTIAL` | Molecule resolved, strength or form not | Safety screening runs on the molecule; the unresolved attribute is named |

**`PARTIAL` is the subtle state.** A medicine can be safely screened for
interactions at the ingredient level while its strength is unknown — but a
dose-limit check cannot run. The engine must state which checks ran and which did
not, per item.

---

## 6. Provenance

Every identity records:

| Field | State |
|---|---|
| Source catalogue | **Implemented** — corpus version in `data/manifest.json` |
| Source version | **Implemented** — hash-pinned |
| Effective date | **Absent** |
| Change history | **Absent** at the entry level |
| Terminology identifier (e.g. RxNorm CUI) | **Partial** — `rxnorm_molecule_map.csv` exists; not a required field |

---

## 7. Catalogue adapters

| Catalogue | Status | Licence posture |
|---|---|---|
| Local corpus (`data/brands.csv`, 2,836 rows) | In use | Mixed; redistribution unverified |
| RxNorm | Mapping table present (`rxnorm_molecule_map.csv`) | US NLM terms; verification required |
| Indian medicine registry (PMBJP) | In use | Government catalogue; **no explicit open licence recorded** |
| UK dm+d | **Not implemented** | Adapter designed, not built |
| Singapore | **Not implemented** | No adapter |

See `docs/integrations/MEDICATION_CATALOGUE_ADAPTERS.md` for the adapter contract
and `docs/data/DATA_LICENSING_REGISTER.md` for the licence position of each.

---

## 8. Known gaps

| Gap | Clinical consequence | Priority |
|---|---|---|
| No pathological/physiological context in the identity (e.g. a modified-release variant) | Formulation-specific rules cannot fire | Medium |
| Multilingual extraction unvalidated | Non-English prescriptions cannot be relied on | **High** for the Indian market |
| No per-entry effective dates | A withdrawn brand remains resolvable | Medium |
| No change history per entry | Cannot audit why an identity changed | Medium |
| Cross-country brand collision not guarded in the model | The same brand name in two markets could resolve across markets | **High** — a global product cannot assume brand uniqueness |
| Strength/form parsing is bounded | Atypical expressions ("2 x 500 mg") may not decompose | Medium |

### 8.1 The gap that blocks internationalisation

**Cross-country brand collision** is the one that must be closed before any market
outside India. "Crocin" in India is paracetamol; a differently-composed product
elsewhere may share a name. The identity model supports a `country` component, but
resolution does not currently *require* one — so a query without a market context
could resolve against the wrong country's catalogue.

The fix is a required country parameter on resolution, mirroring the `Principal`
arity pattern that made tenant isolation safe: make the correct call the only one
that compiles.

---

## 9. Acceptance criteria for the identity model

| Criterion | State |
|---|---|
| Brand, ingredient, salt, strength, concentration, form, route, release are distinct fields | **Met** |
| Combination products decompose into ingredients | **Met** |
| Ambiguous identity never auto-confirms | **Met** |
| Unresolved identity blocks downstream plan | **Met** |
| Fuzzy matches flagged and not auto-confirmed | **Met** |
| Missing strength does not silently permit a dose check | **Met** |
| Country context required for resolution | **Not met** |
| Per-entry effective dates and change history | **Not met** |
| Multilingual extraction validated | **Not met** |
