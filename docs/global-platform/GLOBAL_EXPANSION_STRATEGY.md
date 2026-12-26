# Global Expansion Strategy

**Document ID:** GP-006
**Version:** 1.0
**Status:** `BUSINESS ASSUMPTION` — **no market has been entered; no international activity exists**
**Date:** 2026-12-26

> **The constraint that governs everything below.** The company has not made a sale in
> its home market, has no licensed corpus, and has no regulatory classification. An
> expansion strategy at this stage is a *sequencing plan for later*, not a plan being
> executed. It exists so that the architectural decisions taken now do not foreclose
> the markets chosen later.

---

## 1. The expansion principle

> **Build for five markets. Sell in one. Enter the second only when the first is proven.**

This is not caution for its own sake. Healthcare software expansion fails for a
specific, predictable reason: each market carries a different regulatory
classification, a different medicine catalogue, a different privacy regime and a
different clinical vocabulary. A company that enters three at once builds three
half-products and validates none.

---

## 2. Market sequencing and the reason for each position

| # | Market | Entry driver | Primary blocker | Realistic timing |
|---|---|---|---|---|
| **1** | **India** | Home corpus, language, network, lowest regulatory distance, founder can sell | Corpus licence; CDSCO classification | Now |
| **2** | **United Kingdom** | English clinical workflow reusable; single regulator; documented NHS procurement; high ACV | UK classification; UK GDPR/DUAA programme; dm+d adapter | Year 2–3 |
| **3** | **Singapore** | Compact, English, digitally mature, single regulator, ASEAN springboard | HSA classification; PDPA programme; local catalogue | Year 3 |
| **4** | **United States** | Largest value per customer | §520(o) analysis; HIPAA programme; US corpus; well-funded competitors | Year 4+ |
| **5** | **European Union** | Large, but highest burden | MDR Rule 11 class; notified body; AI Act; EU corpus | Year 5+ |

### 2.1 Why the UK is second, not the US

| Factor | UK | US |
|---|---|---|
| Regulator count | 1 (MHRA) | 1 federal + state variation |
| Clinical language reuse | Direct | Direct |
| Procurement accessibility | Documented, structured | Fragmented across IDNs |
| Competitive intensity | Moderate | **Very high, well-funded** |
| Reusable evidence | Partly (English-language validation) | Partly |
| Cost to first sale | Moderate | **High** |

The UK offers a comparable revenue per customer, a simpler regulatory path and far less
competitive intensity. It is the correct second market for a company with no capital to
spare.

### 2.2 Why the EU is last despite its size

MDR Rule 11 turns on whether a missed finding could cause death or irreversible
deterioration. For an interaction checker, the honest answer is that it could — which
points toward **class III**, not the comfortable IIa. A class III pathway requires a
notified body, a certified QMS, and clinical evidence of a standard this company does
not yet have.

**Entering the EU first would consume the entire capital base on one market's
compliance.**

### 2.3 The sequencing trap to avoid

A company that enters the US or EU first, fails, and then retreats to India has usually
spent its runway and its credibility. **The reverse order is recoverable; the forward
order is not.**

---

## 3. What must be globally ready before the second market

| Capability | Required | State |
|---|---|---|
| **`country` a required parameter on identity resolution** | Yes | **Absent — the single blocking gap** |
| Terminology adapter contract | Yes | Defined |
| Live adapter for the second market's catalogue | Yes | Absent |
| Regulatory configuration per market | Yes | Absent |
| Data residency control | Yes | Absent |
| Consent model per market | Yes | Absent |
| Locale framework (language, units, dates) | Yes | Partial |
| Pricing configuration per market | Yes | Absent |

### 3.1 Why the `country` parameter blocks everything

Brand names are reused across markets for different products. If identity resolution
accepts an optional country, every existing call site keeps compiling while a query
silently resolves against the wrong market's catalogue. **The correct pattern is the
arity break** — the same mechanism that made tenant isolation safe, applied to
geography.

**This must be closed before any adapter is built**, because retrofitting it after five
adapters exist means editing five call sites and hoping each chose correctly.

---

## 4. Market entry modes

| Market | Mode | Why |
|---|---|---|
| India | Direct founder-led → reseller at scale | The founder can sell here; a partner extends reach once the motion works |
| UK | Embedded in an EMR/HIS partner product | Avoids a UK sales team before the product is validated there |
| Singapore | Partner or direct with a local representative | Small enough to serve directly; needs a regulatory presence |
| US | Partner first, direct never (unless acquired) | Regulatory and competitive cost makes direct entry unattractive |
| EU | Partner or acquisition | The MDR burden makes direct entry unattractive at this stage |

### 4.1 The partnership dependency

Every market beyond India depends on a partner, and no partnership has been discussed.
That is not a reason to plan differently; it is a reason to be explicit that **the
international plan is contingent on finding a partner in each market**, which is itself
unproven.

---

## 5. Localisation beyond translation

| Dimension | India | UK | SG | US | EU |
|---|---|---|---|---|---|
| Medicine catalogue | Partial | ✗ | ✗ | Partial (RxNorm static) | ✗ |
| Clinical references | Partial | ✗ | ✗ | ✗ | ✗ |
| Language | Partial | English | English | English | Multilingual |
| Units / dates | ✗ | ✗ | ✗ | ✗ | ✗ |
| Privacy regime | ✗ | ✗ | ✗ | ✗ | ✗ |
| Residency | ✗ | ✗ | ✗ | ✗ | ✗ |
| Consent model | ✗ | ✗ | ✗ | ✗ | ✗ |
| Regulatory config | ✗ | ✗ | ✗ | ✗ | ✗ |
| Pricing | ✗ | ✗ | ✗ | ✗ | ✗ |

**Every row is incomplete, including India's.** The product is not localised for its
home market in the sense this table means.

---

## 6. The economics of expansion

| Question | Honest answer |
|---|---|
| Can Indian economics fund expansion? | Unknown — the corpus licence cost is unpriced and could make Indian pricing unviable |
| What does entering the UK cost? | Classification, QMS certification, dm+d adapter, UK GDPR programme, partner development — estimated ₹1.5–3 crore, unverified |
| What does entering the US cost? | 510(k) if required, HIPAA programme, US corpus licence, sales — estimated ₹3–8 crore, unverified |
| Is expansion fundable at seed? | No. It requires Series A capital and a proven home market |
| Does expansion increase or decrease founder ownership risk? | **Increases it** — every market costs capital and time before it returns revenue |

### 6.1 The founder-ownership consequence

Each additional market before profitability is a call on capital, and capital is
dilution. The `FOUNDER_WEALTH_MODEL.md` shows that reaching the ₹100 crore objective
depends more on disciplined dilution than on exit price. **Expansion is therefore a
dilution decision as much as a growth decision**, and should be justified by
demonstrated demand in a new market, not by market size.

---

## 7. Expansion gates

A market may be entered only when all of these hold.

| # | Gate | Rationale |
|---|---|---|
| 1 | Home market has 10+ paying customers and positive unit economics | Expansion from strength, not from stagnation |
| 2 | Corpus licence covers the target market's rights | International rights are separately negotiated |
| 3 | Regulatory classification obtained for that market | No unclassified clinical deployment |
| 4 | Privacy programme meets that market's regime | Non-negotiable |
| 5 | A partner or a named local presence exists | Distribution before product |
| 6 | Capital allocated and ring-fenced | Expansion must not consume the core business |
| 7 | Local clinical advisor engaged | Clinical credibility is local |

**Zero of seven gates are met for any market, including that gate 1 is unmet for
India.**

---

## 8. Status summary

| Element | State |
|---|---|
| Markets entered | **0** |
| International customers | **0** |
| Markets with a completed regulatory assessment | **0** |
| Partners identified | **0** |
| `country` parameter required | **No** — blocking gap |
| Localisation beyond India | **None** |
| Expansion gates met | **0 of 7** |

**The expansion strategy is a constraint document, not a plan in motion.** Its value is
that it has already identified the one architectural change (`country` as a required
parameter) that must happen now, cheaply, to avoid an expensive retrofit later.
