# International Go-to-Market

**Document ID:** BIZ-009
**Version:** 1.0
**Status:** `BUSINESS ASSUMPTION` — **no international market has been entered, assessed commercially, or discussed with any party**
**Date:** 2026-12-26

> **No international activity has occurred.** The sequencing below is a planning
> decision consistent with the founder's stated ambition. It confers no permission to
> launch in any market, and each market remains gated on the regulatory assessment in
> `docs/regulatory/` and on a corpus that is licensed for that market.

---

## 1. The sequencing decision

| # | Market | Why this position | Gate before entry |
|---|---|---|---|
| **1** | **India** | Home market; language fit; the corpus is Indian; the founder's network; lowest regulatory distance | Corpus licence; India classification |
| **2** | **United Kingdom** | English-language clinical workflow is directly reusable; NHS procurement is documented and reachable; single regulator | UK classification; UK GDPR programme |
| **3** | **Singapore** | Compact, English-language, digitally mature; single regulator; credible ASEAN base | HSA classification; PDPA programme |
| **4** | **United States** | Largest market by value but highest regulatory and competitive cost | §520(o) analysis; HIPAA programme; US corpus |
| **5** | **European Union** | Highest regulatory burden (MDR + AI Act); strongest incumbents | MDR classification; notified body; EU corpus |

### 1.1 Why not start with the biggest market

The US and EU offer the highest revenue per customer and the highest cost to enter. A
company with no revenue, one founder and no licensed corpus cannot absorb a 510(k) or a
notified body process. **Entering the largest market first is the most common way an
early healthcare company runs out of money before it runs out of ambition.**

### 1.2 The corollary that must be accepted

India first means **Indian price points first**. The financial model's ₹3–8 lakh
hospital ACV is a fraction of a US or UK contract. The company must be viable at Indian
economics before it earns the right to sell at Western ones — and the corpus licence
cost, which is not priced in Indian rupees per Indian seat, could make Indian economics
unviable.

**This is the central tension of the whole plan**, and it is why the licence
negotiation is the first item on the human action register.

---

## 2. What "global-ready architecture, single-market launch" means

The mission requires global readiness now and one deployment at a time. The distinction
is real and must be enforced in code, not just in intent.

| Capability | Global-ready (build now) | Deployed (launch later) |
|---|---|---|
| Country on medicine identity | **Required parameter** — currently missing | India only |
| Terminology adapters | Contract defined; India implemented | Add per market |
| Regulatory configuration | Per-market config file | India only |
| Data residency | Tenant-level field | India only |
| Locale (language, units, dates) | Framework in place | English + Hindi priority |
| Consent model | Per-market policy | India only |
| Pricing | Configurable per market | India only |

### 2.1 The one architectural gap that blocks all of it

`MEDICATION_CATALOGUE_ADAPTERS.md` §4 records that **`country` is not a required
parameter on identity resolution**. Brand names are reused across markets for different
products. Until this is a required argument — the same arity-break pattern that made
tenant isolation safe — every market launch carries a silent identity risk.

**This is the single highest-priority international engineering task**, and it is
entirely within engineering control.

---

## 3. Market entry requirements, per market

### 3.1 India

| Requirement | State |
|---|---|
| Corpus licensed for commercial use | **No** — CC BY-NC-SA blocker |
| CDSCO classification | **No** — assessment pending |
| DPDP compliance programme | **No** — 4 of 32 privacy controls |
| Local entity | **No** |
| Language support | Partial — Devanagari present, extraction unvalidated |
| Pricing validated | **No** |

### 3.2 United Kingdom

| Requirement | State |
|---|---|
| UK device classification | **No** |
| UKCA/CE position at launch date | **Confirmation required** — time-sensitive |
| UK GDPR / DUAA programme | **No** |
| UK medicine catalogue (dm+d) adapter | **No** |
| NHS procurement readiness (e.g. DTAC-type assurance) | **No** |
| Local presence or partner | **No** |

### 3.3 Singapore

| Requirement | State |
|---|---|
| HSA classification | **No** |
| PDPA programme | **No** |
| Local catalogue | **No** |
| Local representative | **No** |

### 3.4 United States

| Requirement | State |
|---|---|
| §520(o) analysis by counsel | **No** |
| 510(k) strategy if required | **No** |
| HIPAA programme and BAA | **No** |
| US medicine catalogue (RxNorm live adapter) | Partial — static mapping only |
| US clinical validation | **No** |

### 3.5 European Union

| Requirement | State |
|---|---|
| MDR Rule 11 classification | **No** |
| Notified body and QMS certification | **No** |
| AI Act classification for the copilot | **No** |
| GDPR accountability programme | **No** |
| EU authorised representative | **No** |

**No market outside India has any requirement satisfied.** India has none either.

---

## 4. Entry mode, by market

| Mode | Capital needed | Speed | Control | Fit |
|---|---|---|---|---|
| **Direct sales (founder-led)** | Low | Slow | Full | India, first customers |
| **Partner / reseller** | Low | Medium | Partial | India scale; smaller markets |
| **Embedded in a partner's product (API)** | Low | Medium | Low | UK, Singapore via an EMR partner |
| **Local subsidiary** | High | Slow | Full | UK or Singapore after traction |
| **Acquisition of a local player** | Very high | Fast | Full | Only with growth capital |

### 4.1 The recommended mode per market

| Market | Mode | Rationale |
|---|---|---|
| India | Direct, founder-led → partner at scale | The founder can sell here; a reseller extends reach once the motion works |
| UK | Embedded via an EMR/HIS partner | Avoids building a UK sales team before the product is validated there |
| Singapore | Partner or direct with a local representative | Small enough to serve directly; requires a local regulatory presence |
| US | Partner first, direct later | The regulatory and competitive cost makes direct entry premature |
| EU | Partner or acquisition | The MDR burden makes direct entry unattractive at this stage |

---

## 5. Localisation requirements

Beyond language, each market requires genuine local adaptation. The regulatory
assessments in `docs/regulatory/` treat each as a separate qualification question, and
that is correct — a product that is not a device in one market may be a device in
another.

| Dimension | Requirement | India | UK | SG | US | EU |
|---|---|---|---|---|---|---|
| Medicine catalogue | Local brands | Partial | **No** | **No** | Partial | **No** |
| Clinical references | Local guidance | Partial | **No** | **No** | **No** | **No** |
| Language | UI + extraction | Partial | English | English | English | Multilingual |
| Units and dates | Local formats | **No** | **No** | **No** | **No** | **No** |
| Privacy regime | Local compliance | **No** | **No** | **No** | **No** | **No** |
| Residency | Data location | **No** | **No** | **No** | **No** | **No** |
| Consent model | Local requirements | **No** | **No** | **No** | **No** | **No** |
| Regulatory config | Per-market | **No** | **No** | **No** | **No** | **No** |

**Nothing is localised beyond India, and India is incomplete.**

---

## 6. The internationalisation order that follows from the constraints

| Step | Action | Blocks |
|---|---|---|
| 1 | Make `country` a required parameter on identity resolution | Every market |
| 2 | Resolve the corpus licence **with international rights** | Every market |
| 3 | Complete the India classification and launch | Markets 2–5 |
| 4 | Prove the model at Indian economics | Fundraising for international |
| 5 | Build the dm+d adapter and UK classification | UK |
| 6 | Build the Singapore adapter and HSA position | Singapore |
| 7 | Only then assess the US and EU properly | — |

**Step 2 must include international rights, not just Indian ones.** Negotiating a
licence for India alone and discovering at step 5 that the UK rights are separate and
separately priced is a predictable and avoidable failure.

---

## 7. What must never be claimed

| Claim | Why not |
|---|---|
| "Available globally" | No market outside India has any requirement met |
| "ABDM integrated" | No authorisation, no sandbox validation |
| "FHIR-compliant" without qualification | An adapter exists; conformance to a profile is not established |
| "GDPR ready" / "HIPAA ready" | 4 of 32 privacy obligations met |
| "Regulatory cleared in X" | No clearance in any market |
| "Localised for X" | Only India, and incompletely |

---

## 8. Status summary

| Element | State |
|---|---|
| Markets entered | **0** |
| Markets commercially assessed | **0** |
| International customers | **0** |
| Localised markets | **0** |
| `country` parameter required | **No** — critical gap |
| International-rights corpus licence | **No** |
| Partners identified | **0** |
| Regulatory positions established | **0** |

**The international ambition is stated and entirely unexecuted, which is the correct
state for a company that has not yet made its first sale in its home market.** The
sequencing exists so that the first international move is deliberate rather than
opportunistic.
