# Due Diligence FAQ

**Document ID:** FIN-007
**Version:** 1.0
**Status:** `DOCUMENTED_ONLY`
**Date:** 2026-12-26

> **Purpose.** Every question below is one a competent healthcare investor or
> acquirer will ask. The answers are the true ones, including the uncomfortable
> ones. A data room that answers these honestly is more valuable than one that
> answers them flatteringly, because the flattering answers do not survive
> verification.

---

## 1. Clinical and regulatory

**Q: Is this a medical device?**
A: Not determined. Five jurisdiction assessments exist
(`docs/regulatory/`); none has been verified against a live source or reviewed by a
qualified professional. The EU MDR Rule 11 analysis turns on whether a missed
finding could cause death or irreversible deterioration, which points toward a
higher class than would be comfortable. `REGULATORY_ASSESSMENT_PENDING`

**Q: Has it been clinically validated?**
A: No. There is internal test evidence — 1,068 automated tests — and no
independent validation. No study has been run, no ethics approval exists, and no
independently annotated dataset exists. `EXTERNAL_VALIDATION_PENDING`

**Q: What is the accuracy?**
A: **Unmeasured.** No sensitivity, specificity, or calibration figure exists. Any
number quoted would be invented. The validation plan
(`docs/clinical/VALIDATION_MASTER_PLAN.md`) specifies how it would be measured and
deliberately leaves the targets blank until the reference standard exists.

**Q: What happens if it misses an interaction?**
A: It will sometimes. The corpus covers 583 distinct molecules; the Indian market is
far larger. An interaction outside the corpus is not detected. The engine's designed
behaviour is to refuse rather than guess when identity is ambiguous, and to report a
gap rather than a clean result when context is missing — but a pair of in-corpus
molecules with no rule between them produces silence, and the user is not currently
told that the pair was unexamined. That disclosure is a known gap.

**Q: Who signs off the clinical rules?**
A: Nobody. No clinician has reviewed any rule. The corpus was assembled by
engineering from published sources. This is the single largest clinical governance
gap and it is why appointing a clinical lead is the first hire.

**Q: Is there a pharmacist in the loop?**
A: In the workflow, yes — the confirm queue requires human resolution before a plan
can start. In the company, no.

---

## 2. Data and IP

**Q: Do you own the data?**
A: **No.** This is the most important answer in this document. The interaction
corpus is CC BY-NC-SA 4.0. NonCommercial forbids the paid model; ShareAlike
propagates to any derivative. The company currently has no lawful path to selling a
subscription. See `docs/data/DATA_LICENSING_REGISTER.md`.

**Q: What would it cost to fix?**
A: Unknown — no vendor has been quoted. Four options are documented: license
commercially, replace with permissive sources, license a commercial database, or
author the corpus in-house. The recommended path is a commercial licence
short-term and in-house authorship long-term.

**Q: Is the code licensed cleanly?**
A: The source is MIT. The **data** is not, and there is currently no `NOTICE` file
distinguishing them — a redistribution risk the repository creates.

**Q: What IP is owned?**
A: The source code and the engine design. No patent has been filed. The repository
contains patent-related material (`docs/patent/`); its status requires legal review
before it is represented as a filed application.

**Q: Is there any third-party code with copyleft obligations?**
A: Not assessed. Dependency licence scanning is not implemented (SEC-011).

---

## 3. Technical

**Q: What is the architecture?**
A: Two tiers sharing one clinical law — a Python API and a TypeScript web
application — with a parity harness asserting they agree. The safety plane is
deterministic and performs no I/O, so it can be regression-tested and serves during
an identity-provider outage. Full detail in
`reports/global-platform/ARCHITECTURE_ASSESSMENT.md`.

**Q: How is it tested?**
A: 518 API tests, 550 web tests, a frozen evaluation suite, and a red-team suite of
43 cases. All passing. The tests prove the software behaves as specified; they do not
prove the specification is clinically correct.

**Q: What is the technical debt?**
A: Documented in `reports/global-platform/TECHNICAL_DEBT_REGISTER.md`. The
significant items: no rule registry (rules cannot be individually versioned or
rolled back), process-local rate limiting and metrics, no encryption at rest, no
audit export or integrity chain, and no dependency scanning.

**Q: Can it scale?**
A: The deterministic plane is fast and stateless. The database is SQLite, which will
not scale to multi-tenant enterprise; a PostgreSQL migration is a documented
requirement, not yet executed.

**Q: Is it secure?**
A: Authentication is enforced on every patient-data route, tenant isolation is
tested, sessions expire and revoke, passwords use scrypt. It is **not** ready for
real patient data: no encryption at rest, no MFA, no audit export, no retention
policy, no breach process, and 4 of 32 privacy obligations met.

---

## 4. Commercial

**Q: How many customers?**
A: Zero.

**Q: Any pilots or LOIs?**
A: None.

**Q: Revenue?**
A: Zero.

**Q: Have you spoken to potential customers?**
A: No. 29 discovery interviews are planned and none has been conducted. The personas
in `docs/business/ICP_AND_BUYER_PERSONAS.md` are constructed and labelled as
unvalidated.

**Q: What is the pricing?**
A: A hypothesis. Per pharmacist seat, ₹1,500–3,000/month for clinics, ₹2,500 for
hospitals. Untested against any buyer. No price has been quoted.

**Q: Who is the competition?**
A: Established commercial drug databases (better corpora, regulatory acceptance),
hospital information systems (distribution), and other digital-health startups
(speed). The company is not first and does not yet have a defensible moat.

**Q: What would the moat be?**
A: Not the corpus — competitors license theirs too. The candidates are a governed,
clinically-signed rule registry, an evidence base of measured performance, and the
audit trail as a product. None of the three is complete.

---

## 5. Team

**Q: Who is on the team?**
A: One founder. No employees. No clinical lead. No CTO beyond the founder.

**Q: What is the hiring plan?**
A: `docs/company/HIRING_PLAN.md`. First three hires: clinical lead (fractional
acceptable), clinical pharmacist, founding engineer. All depend on funding.

---

## 6. Financial

**Q: What are you raising?**
A: ₹2–4 crore pre-seed, as a planning assumption. No round is open and no investor
has been contacted.

**Q: What is the valuation?**
A: Not set. The cap table model assumes ₹12 crore pre-money for illustration only.

**Q: What is the runway?**
A: ~19–24 months on ₹3 crore at the modelled burn. Tight, because the first paid
customer is modelled at month 9 and the mid-market sales cycle at 6 months.

**Q: When is break-even?**
A: Modelled year 3. That depends on the corpus licence staying near ₹30 lakh/year,
which is unquoted.

**Q: What is the founder's ownership target?**
A: 20–25% at a major liquidity event. The model shows 35.4% after three rounds and
25.8% after four, with disciplined ~20% dilution per round.

---

## 7. The questions that decide the investment

These are the four that actually matter, stated so they cannot be avoided.

| # | Question | Honest answer today |
|---|---|---|
| 1 | Can the corpus be licensed at a price the market will bear? | **Unknown** — no quote obtained. This determines whether a business exists. |
| 2 | Is advisory screening a regulated device, and at what class? | **Unknown** — assessment pending. Determines cost and timeline to first sale. |
| 3 | Will hospitals pay for advisory screening they must still review? | **Unknown** — zero interviews. |
| 4 | Can a clinical lead be recruited to a one-person pre-revenue company? | **Unknown** — not attempted. Without one, nothing can be signed. |

**An investor who is comfortable with four unknowns of this weight is the right
investor. One who is not should pass, and the company is better served by that pass
than by a cheque that arrives with expectations the company cannot meet.**

---

## 8. Prohibited statements

No document in this data room, and no conversation, may state:

- That the product is clinically validated, safe and effective, or certified.
- Any accuracy, sensitivity or specificity figure.
- That any regulator has been approached or has responded.
- That any hospital, clinic or vendor is a customer, pilot, or prospect in
  discussion.
- That any investor has expressed interest.
- That the company is incorporated, or that any licence or agreement exists.
