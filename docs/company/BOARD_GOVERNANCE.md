# Board Governance

**Document ID:** CO-005
**Version:** 1.0
**Status:** `DOCUMENTED_ONLY` · `HUMAN_APPROVAL_REQUIRED` — **no board exists**
**Date:** 2026-12-26

> **There is no board.** This document proposes a structure, the reserved matters it
> should hold, and the information it should receive. It is a preparation artefact for
> the founder and for counsel drafting the Articles of Association.

---

## 1. Board composition over time

| Stage | Seats | Composition | Rationale |
|---|---|---|---|
| **Pre-incorporation** | — | None | No company |
| **At incorporation** | 2 | Founder + a second director (statutory minimum in India) | The second director is often a family member or advisor; that person should understand they hold a statutory role, not a strategic one |
| **Pre-seed close** | 3 | 2 founder-aligned + 1 investor | Investor board seat is normal at pre-seed only if the cheque is large; at ₹2–4 crore, **observer rights are usually sufficient for the investor** |
| **Seed close** | 3 | 2 founder-aligned + 1 investor | Standard |
| **Series A** | 5 | 2 founder + 2 investor + 1 independent | Independent director becomes essential |
| **Growth** | 5–7 | Balanced with independents in the majority | Governance maturity before a liquidity event |

### 1.1 The pre-seed board question

At ₹2–4 crore, the founder should resist granting a full board seat.
**Observer rights plus information rights** give the investor what they actually need
(visibility) without giving them a vote on hiring and strategy at the stage when the
founder most needs to move quickly.

If a seat is unavoidable, negotiate:
- a **2-person board** where the founder has a casting vote, or
- a seat that converts to a full vote only at the next round.

### 1.2 The second director at incorporation

Indian private limited companies require at least two directors. For a solo founder
this is a real constraint and a real risk: the second director holds statutory
liability and, in a dispute, a vote.

**Choose someone whose interests are aligned and whose role is documented.** An
advisor or family member is common. The founder agreement and the Articles should make
clear that the second director's role is statutory and that their appointment can be
changed by the founder's ordinary resolution while the founder holds a majority.

---

## 2. Board reserved matters

Restated from `GOVERNANCE_CHARTER.md` §4.2 with the board-specific additions.

| Matter | Board approval required | Investor consent required |
|---|---|---|
| Annual budget | Yes | No |
| Hiring/dismissing C-level | Yes | No |
| Raising capital | Yes | Yes (typically) |
| Acquisition or disposal | Yes | Yes |
| Entering a new regulated market | Yes | Notification |
| **Changing a clinical rule or threshold** | Yes, on Clinical Committee recommendation | No |
| **Releasing a clinical function** | Yes, on Clinical Committee recommendation | No |
| Related-party transaction | Yes, interested party recused | Yes if material |
| Incurring debt above threshold | Yes | Yes if material |
| Changing accounting policy or auditor | Yes | Notification |
| Approving the annual accounts | Yes | No |

### 2.1 The matter that must never be an investor decision

**A clinical rule change must never be subject to investor consent.** Investors are
not qualified to assess clinical safety, and a consent right over clinical content
would make them a de facto manufacturer of a medical device — a liability they do not
want and a governance failure the company cannot afford.

If an investor requests such a right, the correct response is to explain the
regulatory consequence. It is a rare case where refusing a term protects both parties.

---

## 3. Information rights

What the board receives, and when.

| Item | Frequency | Timing |
|---|---|---|
| Management accounts (P&L, cash, runway) | Monthly | Within 15 days of month end |
| KPI dashboard (ARR, logos, churn, usage) | Monthly | With management accounts |
| **Clinical safety report** (incidents, CAPA status, rule changes) | Monthly | With management accounts |
| Security report (incidents, open findings) | Quarterly | — |
| Regulatory status report | Quarterly | — |
| Product roadmap update | Quarterly | — |
| Annual budget | Annually | Before the financial year |
| Audit report | Annually | Within statutory period |
| Cap table | On change | Within 15 days |

### 3.1 The clinical safety report is not optional

Most startups report financials. A healthcare company must also report clinical
safety, because that is the risk that can end the company and it is invisible in the
financials until it is too late.

The report should state, each month: incidents opened and closed, CAPA status, rules
added or changed, any deviation from the validated configuration, and any customer
report of a missed finding — even if unconfirmed.

---

## 4. Meeting cadence and conduct

| Meeting | Frequency | Duration | Quorum |
|---|---|---|---|
| Board meeting | Quarterly (monthly in the first year) | 2 hours | Majority, including one founder director |
| Audit/Risk Committee | Quarterly, before the board | 1 hour | 2 members |
| Clinical Safety Committee | Monthly | 90 minutes | Clinical chair + one other |
| Shareholder meeting | Annually (statutory) | — | Statutory |

### 4.1 The standing agenda

1. Minutes of the previous meeting and actions arising
2. CEO report: performance against plan
3. Financial report and runway
4. **Clinical safety report** (always an agenda item, never skipped for time)
5. Security and regulatory status
6. Commercial pipeline
7. People and hiring
8. Reserved matters requiring decision
9. Any other business
10. Closed session (independent directors without management)

**The closed session matters.** A board that can only meet with management present
cannot discuss management performance. It should be a standing item from the first
meeting with an independent director.

---

## 5. Committees

| Committee | Members | Delegated authority |
|---|---|---|
| **Clinical Safety** | Clinical lead (chair), pharmacist, safety officer, regulatory | Approve rules; accept residual risk; suspend a clinical function |
| **Audit/Risk** | Independent director (chair), one other non-executive | Financial controls, risk register, internal audit, auditor relationship |
| **Remuneration** | Independent director (chair), one other | Executive pay and ESOP allocation (once there are employees) |
| **Information Security** | CTO, security lead, DPO | Security posture, incident response, certification roadmap |

### 5.1 The Clinical Safety Committee's special status

It reports to the board, not to the CEO, and its chair has a standing right to call a
board meeting. This is unusual for a company this size and it is deliberate: the whole
point is that clinical judgement is not subordinate to commercial urgency.

---

## 6. Director duties and liabilities

| Duty | Detail |
|---|---|
| Act in good faith in the company's interest | Statutory |
| Exercise due care and skill | Statutory |
| Avoid conflicts of interest | Statutory; declare and recuse |
| Not to misuse company property or information | Statutory |
| Comply with the Articles and shareholders' agreement | Contractual |
| **Clinical oversight duty** | Where a director knows of a clinical safety concern, they must act on it — passive knowledge is not a defence |

### 6.1 Director and officer insurance

**Not arranged.** D&O insurance becomes advisable at the first external director and
necessary before a regulated product launch. A director asked to join a
pre-revenue healthcare startup will ask about it.

---

## 7. Founder control protections

If the founder intends to retain 20–25% at exit, board control matters as much as
equity percentage. Protections to negotiate **at incorporation**, when they cost
nothing:

| Protection | Mechanism | Cost at incorporation vs Series A |
|---|---|---|
| Board control while majority shareholder | Articles provision | Free vs a negotiation |
| Casting vote for the founder-chair | Articles | Free vs unlikely to be granted |
| Removal of directors only by founder resolution while >50% | Articles | Free vs resistance |
| No investor consent over clinical content | Articles + SHA | Free vs a fight |
| Founder share class with weighted voting | Articles | Free vs expensive |

**Every one of these is cheaper before the first cheque than after it.** This is the
same principle as the IP assignment and the ESOP pool: the founder has the most
leverage when the company is worth least.

---

## 8. Board effectiveness

| Practice | Requirement |
|---|---|
| Board evaluation | Annual, informal until Series A, formal thereafter |
| Director onboarding | A briefing pack on the clinical, regulatory and security position |
| Conflict register | Maintained by the company secretary |
| Succession plan | For the CEO from Series A |
| Minutes | Written for every meeting, approved at the next |

### 8.1 The onboarding pack a healthcare director needs

A director joining a healthcare company must understand what the product does and does
not claim. The pack should include `docs/clinical/INTENDED_USE.md`,
`docs/clinical/CLINICAL_EVIDENCE_REGISTER.md` (so they know nothing is validated), and
the current open findings from the security and clinical registers.

A director who does not know the evidence position cannot discharge the oversight duty
described in §6.

---

## 9. Status summary

| Item | State |
|---|---|
| Company incorporated | **No** |
| Board constituted | **No** |
| Second director identified | **No** |
| Articles drafted with reserved matters | **No** |
| Committees established | **No** |
| D&O insurance | **No** |
| Information rights defined | This document |
| Clinical safety reporting | **No** — no committee to report to |
| Board meetings held | **0** |
