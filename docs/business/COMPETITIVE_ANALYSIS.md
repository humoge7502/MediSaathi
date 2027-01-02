# Competitive Analysis

**Document ID:** BIZ-007
**Version:** 1.0
**Status:** `BUSINESS ASSUMPTION` — **no competitor product has been evaluated in use; no pricing has been verified**
**Date:** 2026-12-26

> **No competitor has been tested.** No trial account has been created, no sales
> conversation with a competitor's customer has occurred, and no pricing has been
> confirmed from a public source during this session (web retrieval was unavailable).
> The analysis below is a structural map of the competitive landscape built from
> category knowledge, not from verified current product information.

---

## 1. The honest headline

**MediSaathi is not first, not unique, and does not currently hold a defensible
advantage.** It has a working deterministic engine, unusually good evidence
discipline, and no licence to sell its clinical content.

Any analysis that concluded otherwise would be flattering to the point of being
useless. The purpose of this document is to identify where an advantage *could* be
built, not to assert one exists.

---

## 2. Competitive categories

| Category | What they sell | Their structural advantage | Their structural weakness |
|---|---|---|---|
| **Commercial drug knowledge databases** | Licensed interaction/contraindication corpora, often with APIs | Decades of curation; regulatory acceptance; comprehensive coverage; existing hospital relationships | Expensive; sold as data, not as workflow; integration burden falls on the buyer |
| **Hospital information systems / EMR** | The clinical workflow itself, with screening bundled | Distribution; workflow ownership; screening is a feature they can add at near-zero marginal price | Screening is rarely their strength; alert fatigue is a known failure mode; slow to improve |
| **Pharmacy management systems** | Dispensing workflow, inventory, sometimes interaction checks | Own the counter; daily use | Checks are often basic; limited clinical depth; not designed for pharmacist review workflow |
| **Clinical decision support vendors** | Screening, dosing, order sets integrated into EMRs | Depth; integration experience; reference customers | Enterprise-only pricing; long implementations; not built for Indian market economics |
| **Other health-tech startups** | AI-driven medication tools | Speed; funding; modern UX | Often probabilistic and unvalidatable; frequently overstate accuracy; thin clinical governance |
| **Free reference apps** | Drug information lookup | Ubiquity; zero price; familiar to prescribers | No patient context; no audit trail; no workflow; no institutional accountability |

---

## 3. Where MediSaathi actually differs

Three genuine differences, and an honest assessment of whether each is durable.

### 3.1 Determinism

**The claim:** the safety plane performs no I/O and makes no model call, so it is
regression-testable and reproducible.

**Is it durable?** **No.** Any competent team can build a deterministic rule engine.
It is a design choice, not a technology moat.

**What it does buy:** it is the reason a hospital's clinical governance committee can
approve the system at all. A probabilistic engine cannot be validated, and an
unvalidatable system cannot pass a serious clinical review. Determinism is a
*sales-enablement* property more than a defensive one.

### 3.2 Evidence discipline

**The claim:** the repository contains a measured audit, a claims register with 38
catalogued claims of which 12 are explicitly unsupported, a risk file that names its
own weakest control, and a licence register that documents a blocker against the
company's own business model.

**Is it durable?** **Partly.** A competitor can copy the practice. What they cannot
quickly copy is the *accumulated record* — years of frozen evaluations, annotation
provenance and version history. That compounds and is genuinely hard to replicate.

**Current state:** the practice exists; the accumulated record does not. The company is
at the beginning of the compounding curve, not ahead of it.

### 3.3 The audit trail as a product

**The claim:** the defensible record of what was checked, by whom, and what was found
is what hospitals actually buy — more than the intelligence itself.

**Is it durable?** **Yes, if built properly.** An audit trail that survives an
inspection is partly product and partly governance, and governance takes time and
discipline to build. It is the most defensible of the three.

**Current state:** the audit log exists with actor and organisation; export, integrity
chain and retention do not. The moat is designed and not built.

---

## 4. Competitive positioning matrix

How the platform compares, assessed honestly against the categories above.

| Dimension | Commercial DBs | HIS/EMR | CDS vendors | Startups | MediSaathi |
|---|---|---|---|---|---|
| Corpus breadth | **Strong** | Varies | Strong | Weak | **Weak** — 583 molecules |
| Corpus licence clear | Strong | Strong | Strong | Varies | **No — blocked** |
| Clinical validation | Strong | Varies | Strong | **Weak** | **None** |
| Determinism | N/A (data) | Varies | Often yes | **Usually no** | **Yes** |
| Workflow depth | None | **Strong** | Strong | Weak | Moderate |
| Indian market fit | Varies | Strong | **Weak** (enterprise pricing) | Moderate | Assumed, untested |
| Audit trail | None | Varies | Strong | Weak | **Partial** |
| Regulatory status | Established | Varies | Established | Often none | **None** |
| Price point for Indian mid-market | High | Bundled | **Very high** | Low | Not set |
| Distribution | Strong | **Strongest** | Strong | None | **None** |

**Reading the matrix:** the company is strongest where the incumbent is weakest
(determinism, Indian price point, workflow focus) and weakest where the incumbent is
strongest (corpus, validation, distribution). That is a normal startup position, and it
is only viable if the company wins on the dimensions it can control before it needs the
ones it cannot.

---

## 5. The competitive threat that matters most

**An EMR vendor bundling screening for free.**

This is the realistic existential competitive risk. An HIS vendor already owns the
workflow, already has the hospital relationship, and can add a screening module at near
zero marginal price — even a mediocre one — and make it "good enough" for procurement.

| If this happens | MediSaathi's position |
|---|---|
| Bundled screening is basic | Compete on quality; win the pharmacists who distrust it |
| Bundled screening is good | The standalone clinical tier loses; the API tier survives |
| Bundled screening is free | Price collapses for the feature; sell the audit trail and the evidence instead |

**The strategic implication:** the company should not plan to win by having a better
checker. It should plan to win by having the **defensible record and the governed rule
corpus**, which an EMR vendor would rather license than build. That makes the API tier
strategically more important than the clinical tier, which is the opposite of the
obvious reading.

---

## 6. Where not to compete

| Do not compete on | Why |
|---|---|
| Corpus comprehensiveness | The incumbents have decades and licensed content |
| Price against a bundled feature | A bundled feature has no marginal price |
| Enterprise CDS features (order sets, dosing protocols) | Requires validated content and deep integration |
| Consumer apps | No revenue model, high support burden, direct patient-safety surface |
| Being "AI-powered" | It is not a differentiator and it invites the accuracy question |

---

## 7. Competitive intelligence required

What the company does not know and must find out.

| # | Question | How to answer |
|---|---|---|
| 1 | What do Indian mid-sized hospitals actually use for interaction checking today? | Discovery interviews |
| 2 | What do the commercial databases charge in India? | Vendor quotes (required anyway for the licence decision) |
| 3 | Do HIS vendors already bundle screening, and how good is it? | Buyer interviews; product demos |
| 4 | What is the actual flag volume of the competing tools? | Ask users; ask for screenshots |
| 5 | What do pharmacists distrust about existing tools? | The discovery interviews |
| 6 | Is there a price point at which hospitals would switch? | Price-card experiments |

**None of these has been answered.** Every one requires a conversation the company has
not had.

---

## 8. Status summary

| Element | State |
|---|---|
| Competitor products evaluated | **0** |
| Competitor pricing verified | **0** |
| Buyer interviews about competitors | **0** |
| Defensible advantage held today | **None** |
| Defensible advantage designed | Three, none built |
| Most likely competitive threat identified | EMR bundling |
| Response strategy | Prioritise the API tier and the audit trail |

**The company is not currently competitive on the dimensions that decide a purchase.**
It has a foundation from which competitiveness could be built, and a clear-eyed view of
what that requires. That is a starting position, not an advantage.
