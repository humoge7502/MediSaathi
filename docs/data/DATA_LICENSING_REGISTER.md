# Data Licensing Register

**Document ID:** DATA-001
**Version:** 1.0
**Status:** `DOCUMENTED_ONLY` for the register · the underlying licence position is `BLOCKED` for commercial use
**Date:** 2026-12-26

> **The finding this register exists to make impossible to overlook.** The
> interaction corpus — the largest and most clinically important table in the
> product — is licensed CC BY-NC-SA 4.0. **NonCommercial** forbids the paid SaaS
> model outright. **ShareAlike** obliges any derivative corpus to carry the same
> licence. The business model and the data licence are in direct conflict, and no
> amount of engineering resolves it.

---

## 1. Licence position, per dataset

Row counts measured from the shipped files, not quoted from metadata.

| Dataset | File | Rows | Upstream | Licence | Commercial use | Redistribution |
|---|---|---|---|---|---|---|
| Interaction corpus | `data/interactions.csv` | **9,660** | DDInter 2.0 + repo-authored DataPack | **CC BY-NC-SA 4.0** | **FORBIDDEN** | NonCommercial only |
| WHO AWaRe classification | derived, in brands | 67 antibiotics | WHO AWaRe book | **CC BY-NC-SA 3.0 IGO** | **FORBIDDEN** | NonCommercial only |
| QT prolongation | `data/reference/qt_prolonging.csv` | **47** | CredibleMeds-category equivalent | `sources.json`: "needs production license" | **BLOCKED** | Unresolved |
| Brand catalogue | `data/brands.csv` | **2,836** | Jan Aushadhi PMBJP + DataPack | Mixed; government catalogue with **no explicit open licence** | **UNVERIFIED** | `sources.json`: "unverified" |
| Contraindications | `data/contraindications.csv` | **1,267** | openFDA SPL + EMC SPC + DataPack | Mixed: US Gov work + publisher copyright | **MIXED** | Mixed |
| Dose caps | `data/reference/dose_caps.csv` | **305** | Repo-authored | Repository's own (MIT) | **CLEAR** | Clear |
| RxNorm mapping | `data/reference/rxnorm_molecule_map.csv` | — | US NLM RxNorm | NLM terms | **VERIFY** | Verify |
| Confusables | `data/reference/salad_confusables.csv` | — | Repo-authored | Repository's own | **CLEAR** | Clear |
| FAERS/PvPI signals | `data/reference/faers_pvpi_signals.csv` | 148 | openFDA / PvPI | Mixed | **UNUSED** | — |
| Adherence studies | `data/reference/adherence_studies.json` | 8 | Literature | Publisher copyright per study | **UNUSED** | — |

### 1.1 The two files nothing reads

`faers_pvpi_signals.csv` and `adherence_studies.json` are hash-pinned in
`data/manifest.json` and referenced by **no runtime path**. They are provenance
records describing themselves. A hash gate over a file with no consumer protects
nothing, and neither file may be counted as coverage.

---

## 2. Which datasets actually reach a clinical decision

| Dataset | API tier | Web tier | Clinical role |
|---|---|---|---|
| `brands.csv` | `safety/engine.py` | compiled → `tables.generated.ts` | identity resolution |
| `interactions.csv` | `engine.py` | compiled | interaction findings |
| `contraindications.csv` | `engine.py` | compiled | contraindication findings |
| `dose_caps.csv` | `safety/dosing.py` | → `dose-caps.generated.ts` | dose-limit findings |
| `qt_prolonging.csv` | referenced | referenced | QT risk |

**Four of the five are licence-encumbered.** Only `dose_caps.csv` is clean, and it
is the smallest.

---

## 3. The commercial consequence, stated without softening

The intended business model is Enterprise SaaS + medication-intelligence APIs +
enterprise licensing. Every one of those is a revenue-generating use.

| Intended use | Permitted by current licences? |
|---|---|
| Paid SaaS subscription | **No** — NonCommercial |
| Paid API access | **No** — NonCommercial |
| Enterprise licence to a hospital | **No** — NonCommercial |
| Free/public-interest deployment | Possibly, but ShareAlike then propagates to the derivative corpus |
| Internal evaluation only | Yes |

ShareAlike compounds the problem: even a non-commercial deployment obliges the
derivative corpus to be published under the same licence, which would disclose the
curated corpus to competitors.

---

## 4. Resolution options

None of these is an engineering decision. Each is recorded so the founder can make
a commercial/legal choice with the trade-offs visible.

| Option | What it means | Cost | Time | Risk |
|---|---|---|---|---|
| **A — Commercial licence the corpora** | Negotiate commercial terms with DDInter, WHO (for AWaRe), CredibleMeds, and clarify the government catalogue terms | Licence fees, likely per-seat or per-volume | 2–6 months negotiation | Rights holder may refuse or price prohibitively |
| **B — Replace with permissively licensed sources** | Rebuild the interaction corpus from sources with commercial-friendly licences (e.g. openly licensed drug interaction datasets, or licensed commercial databases) | Engineering rebuild of corpus + revalidation | 3–6 months | Coverage drops; new sources may not exist at scale |
| **C — License a commercial database** | Purchase access to an established interaction database (e.g. a commercial DDI provider) | Significant annual fee | 1–3 months | Vendor lock-in; re-validation required; does not solve the "own the asset" ambition |
| **D — Author the corpus in-house** | Build clinical content from primary literature with pharmacist authorship | Highest cost; requires the clinical team that does not yet exist | 12+ months | Slowest, but produces a defensible owned asset |
| **E — Restrict to non-commercial use** | Deploy only where no revenue is generated | None | Immediate | Contradicts the entire business model |

**Recommendation to the founder:** **C short-term, D long-term.** Option C gets a
lawfully licensable product to market fastest and is the only path compatible with
a pre-seed timeline. Option D is the only path to the "defensible IP" and
"data asset ownership" position that a later round and an eventual acquirer will
pay for. Options A and B are worth pursuing in parallel for specific tables
(AWaRe in particular, where WHO may grant terms).

This is recorded as **H-01** in `reports/global-platform/HUMAN_ACTION_REGISTER.md`.

---

## 5. What must never happen

1. **Never re-license the corpus under MIT.** `LICENSE` covers "the Software". A
   recipient receiving MIT at root with no data notice reasonably concludes MIT
   covers the data too. That is a redistribution risk *created by this
   repository*.
2. **Never ship a NOTICE that implies rights the company does not hold.**
3. **Never describe the data asset as "owned" or "proprietary"** in investor
   material while the corpora are third-party licensed.
4. **Never aggregate unlicensed sources** into a "global" corpus. Every market's
   assessment in `docs/regulatory/` requires controlled data supply.
5. **Never let an automated ingestion pipeline add rows** without a licence check
   for the source.

---

## 6. Required repository changes (not yet made)

| Change | Why | Status |
|---|---|---|
| Add a `NOTICE` file naming every bundled dataset and its licence | MIT at root currently implies coverage of data | **Not done** |
| Add a per-row or per-table licence annotation in `sources.json` | Partial — `sources.json` records licences but not at row level | Partial |
| Add a CI gate that fails if a new dataset is added without a licence entry | Prevents silent accretion | **Not done** |
| Add a `data/LICENSES/` directory with the full text of each upstream licence | Attribution requirement under CC BY | **Not done** |
| Document the ShareAlike propagation risk in `NOTICE` | Legal clarity for downstream | **Not done** |

### 6.1 Why the NOTICE is the highest-priority repository fix

It is the only item on this list that is **entirely within engineering control**,
costs an hour, and removes a redistribution risk the repository currently creates.
The rest depend on decisions or legal review.

---

## 7. Status summary

| Question | Answer |
|---|---|
| Is the shipped data commercially licensable today? | **No** |
| Is the licence position recorded accurately in-repository? | **Yes** — `sources.json` is unusually honest |
| Is there a NOTICE file? | **No** — the gap that creates risk |
| Has any licence been negotiated? | **No** |
| Can the product be sold as-is? | **No** |
| Is this an engineering blocker? | **No** — it is a commercial/legal decision |
| Does it block a medical device QMS? | **Yes** — ISO 13485 requires controlled purchased product |

`BLOCKED`. `HUMAN_APPROVAL_REQUIRED`.
