# United States — Regulatory Assessment (Provisional)

**Document ID:** REG-US-001
**Version:** 0.1 — **PROVISIONAL, SOURCES UNVERIFIED AT DATE OF WRITING**
**Status:** `DOCUMENTED_ONLY` · `REGULATORY_ASSESSMENT_PENDING` · `HUMAN_APPROVAL_REQUIRED`
**Date:** 2026-12-26
**Author:** founding engineering function (not a qualified regulatory professional)

> **Verification warning.** Live retrieval failed during this session
> (`HTTP 402`; see `reports/global-platform/REGULATORY_RESEARCH_LOG.md` §1). No
> URL was opened and confirmed; no document version or section number was
> invented. This is a briefing for US regulatory counsel, not legal advice.

---

## 1. Why the US matters in the sequence

The United States is fourth in the commercial sequence (India, UK, Singapore,
US, EU), but it is assessed early because two US instruments have **global**
reach on product design:

1. The **21st Century Cures Act** clinical-decision-support exclusion is the
   clearest statutory statement anywhere of when advisory software escapes device
   regulation. Its four-criterion test is a useful design discipline even in
   jurisdictions that do not follow it.
2. **HIPAA** shapes the data-handling expectations that enterprise buyers in
   every market now ask about, because US-headquartered vendors set the
   procurement questionnaire standard.

---

## 2. The instruments that plausibly apply

| Instrument | Why it may apply | Status |
|---|---|---|
| **FD&C Act §201(h)** — device definition | Software intended to diagnose, cure, mitigate, treat or prevent disease is a device | To verify |
| **21st Century Cures Act §3060, adding §520(o)** — CDS exclusion | Four-criterion test; software meeting all four is not a device | To verify |
| **21 CFR Part 820** — Quality System Regulation | Applies to device manufacturers; FDA has been transitioning toward ISO 13485 alignment | To verify current status |
| **21 CFR Part 11** — electronic records and signatures | Applies if the platform is used to create records relied upon for regulatory purposes in a regulated environment | To verify applicability |
| **HIPAA Privacy and Security Rules, 45 CFR Parts 160 and 164** | Applies to covered entities and business associates; a SaaS vendor handling PHI on behalf of a covered entity is normally a business associate | To verify |
| **FTC Act §5** — deceptive claims | Applies to every public performance claim regardless of device status | To verify |
| **State health-privacy laws** (e.g. Washington My Health My Data, California CMIA) | May impose obligations beyond HIPAA | To verify by state |

---

## 3. The four-criterion CDS analysis, function by function

The §520(o)(1)(E) exclusion (as commonly summarised) requires **all** of:

1. the software is not intended to acquire, process or analyse a medical image or
   signal from an IVD or other device;
2. it is intended for **displaying, analysing, or printing** medical information
   about a patient or other medical information;
3. it is intended to support or provide **recommendations** to a healthcare
   professional about prevention, diagnosis or treatment, where the professional
   can **independently review the basis** for the recommendation; and
4. it is intended to enable the professional to **independently review the basis**
   so that it is not the intent that the professional rely primarily on the
   software to make a decision.

Applied to this platform. **No row is a determination.**

| Function | Criterion 1 (not image/signal) | Criterion 2 (display/analyse) | Criterion 3 (basis reviewable) | Criterion 4 (not primary reliance) |
|---|---|---|---|---|
| F-01 Formulary lookup | Passes — no image | Passes | N/A — no recommendation | N/A |
| F-02 Text extraction | Passes — text, not image signal (image *input* is different from image *analysis*) | Passes | N/A | N/A |
| F-03 Identity resolution | Passes | Passes | Basis is the candidate list; reviewable | Depends on UI |
| F-04 Interaction screening | Passes | Passes | **Yes if** mechanism + source shown | **Yes if** advisory-only and prescriber retains authority |
| F-05 Contraindication screening | Passes | Passes | **Yes if** condition code + source shown | As F-04 |
| F-06 Duplicate detection | Passes | Passes | Yes — member list shown | As F-04 |
| F-07 Dose-limit check | Passes | Passes | **Yes if** cap and its source shown | As F-04 |
| F-08 Reconciliation | Passes | Passes | Yes — both sides shown | As F-04 |
| F-09 Review queue | Passes | Passes | Yes — the human decides | Strongly favours exclusion |
| F-10 Adherence | Passes | Arguably | No clinical recommendation | Favours exclusion |
| F-11 Escalation | Passes | Arguably | No recommendation | Favours exclusion |
| F-12 Copilot | Passes | Passes | **Weakest link** — generative text may not expose a reviewable basis | **At risk** |
| F-13 Evidence panel | Passes | Passes | N/A | N/A |
| F-14 Analytics | Passes | Passes | N/A | N/A |

### 3.1 The two functions at genuine risk

**F-12 (copilot).** Criterion 4 asks whether the software is intended to enable
independent review such that the professional does not rely primarily on it. A
natural-language answer that *synthesises* rather than *cites* invites primary
reliance. The current build mitigates this by restricting answers to retrieved
knowledge chunks with citations and by refusing out-of-scope questions — but
"mitigated in design" is not "excluded by statute". This requires counsel.

**F-07 (dose limits) combined with any future patient attribute.** Today the
check is molecule-level against a published cap, which is a reference comparison.
The moment a weight, age or renal input is added, the function moves from
"reference" toward "patient-specific recommendation" and criterion 4 weakens
materially. **This is a design constraint, not just a legal one:** adding
paediatric weight-based dosing would change the regulatory posture of the
product, and that consequence must be understood before the feature is scoped.

---

## 4. HIPAA posture

If MediSaathi serves a US covered entity and handles PHI, it is a **business
associate** and requires a Business Associate Agreement. The platform is not
HIPAA-compliant today and must not be described as such.

| Safeguard area | Current state | Gap |
|---|---|---|
| Access control | Authentication enforced on all patient-data routes; role vocabulary exists | MFA not implemented; no OIDC; role checks not yet enforced per-resource |
| Audit controls | Audit log written for key actions with actor and organisation | No export, no integrity chain, no retention policy (SEC-009) |
| Transmission security | TLS expected in deployment; no HSTS enforcement in app (SEC-008) | Deployment-dependent |
| Encryption at rest | Not implemented in the application layer | Depends on storage; SQLite file unencrypted |
| Minimum necessary | Tenant-scoped queries; patient scoping fail-closed | No field-level minimisation policy |
| Breach notification | No process | Organisational gap |
| BAA / vendor inventory | None | Organisational gap |

**Do not claim HIPAA compliance.** The controls above are partial and the
organisational requirements (BAA, breach process, workforce training, risk
analysis) are absent.

---

## 5. What would have to be true before a lawful US clinical deployment

1. **§520(o) analysis completed by counsel** for the F-04..F-09 set and,
   separately, for F-12.
2. **A 510(k) strategy decided** for any function counsel determines is a
   device — including whether a predicate exists and what the intended-use
   statement would be.
3. **QMS conforming to the applicable Part 820 requirements** (or the ISO 13485
   harmonisation path, as currently in transition).
4. **HIPAA Security Rule risk analysis** performed; BAA template ready; breach
   response process written and tested.
5. **Clinical evidence** per `docs/clinical/VALIDATION_MASTER_PLAN.md`, sized to
   the classification.
6. **Data-licence blocker resolved** — the CC BY-NC-SA interaction corpus cannot
   ship in a commercial US product.
7. **FTC claim substantiation** — every accuracy figure published must trace to a
   study the company actually ran.

---

## 6. Unresolved questions for counsel

| # | Question |
|---|---|
| Q-US-1 | Does F-04 (interaction screening) meet all four §520(o) criteria as built? |
| Q-US-2 | Does F-12 (copilot) meet criterion 4 given citation-only answering and scope refusal? |
| Q-US-3 | If F-07 later adds weight or renal input, does that alone require a 510(k)? |
| Q-US-4 | Is a 510(k) required for the aggregate, or can the product be scoped to exclude the regulated function set? |
| Q-US-5 | What is the current status of the Part 820 → ISO 13485 transition and which applies to a first submission? |
| Q-US-6 | Does the platform create records subject to 21 CFR Part 11 in a hospital deployment? |
| Q-US-7 | Which state health-privacy laws apply beyond HIPAA for a B2B SaaS vendor? |
| Q-US-8 | Are there constraints on publishing sensitivity/specificity figures in marketing material? |

---

## 7. Status summary

| Item | State |
|---|---|
| Instruments identified | Yes — 7, §2 |
| Instruments verified against source | **No** |
| §520(o) analysis by counsel | **No** — engineering hypothesis only, §3 |
| Device determination | **No** |
| 510(k) strategy | **No** |
| HIPAA compliance | **No** — partial controls, no organisational programme |
| Lawful to deploy clinically in the US today | **No** |

`REGULATORY_ASSESSMENT_PENDING`. `HUMAN_APPROVAL_REQUIRED`.
