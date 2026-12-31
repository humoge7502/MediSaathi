# Data Room Index

**Document ID:** FIN-009
**Version:** 1.0
**Status:** `DOCUMENTED_ONLY` — an index of documents that exist, with gaps named
**Date:** 2026-12-26 (summary re-derived 2026-12-30, P10-4)

> **This is an index, not a data room.** No diligence process is open. The documents
> listed exist in this repository; the documents marked absent do not exist anywhere,
> and their absence is stated rather than hidden. An investor reviewing this index
> learns the truth in ten minutes rather than discovering it in week three.
>
> Since 2026-12-30 the index is machine-checked by `tools/check_data_room_index.py`
> (CI): every backticked location must exist in the repository, a row without a
> location must say **ABSENT**, and the completeness summary below must equal a
> recount of the rows above it. The gate proves the index is true, not that the
> company is investable.

---

## 1. Corporate

| Document | Location | Status |
|---|---|---|
| Certificate of incorporation | — | **ABSENT** — company not incorporated |
| Memorandum and Articles | — | **ABSENT** |
| Shareholders' agreement | — | **ABSENT** |
| Cap table (actual register) | — | **ABSENT** — only a model exists |
| Cap table scenarios (model) | `docs/fundraising/CAP_TABLE_SCENARIOS.md` | Present |
| Founder agreements | `docs/company/FOUNDER_AGREEMENT_CHECKLIST.md` | Checklist only |
| Board minutes | — | **ABSENT** — no board |
| Statutory filings | — | **ABSENT** |
| Tax registrations (PAN, GST) | — | **ABSENT** |

## 2. IP

| Document | Location | Status |
|---|---|---|
| IP ownership plan | `docs/company/IP_OWNERSHIP_PLAN.md` | Plan only |
| IP assignment deeds | — | **ABSENT** — no employees or contractors yet |
| Patent filings | `docs/patent/` | Materials exist; **filing status requires legal review** |
| Trademark | — | **ABSENT** |
| Open-source licence inventory | `LICENSE`, `NOTICE` | `LICENSE` present (MIT); `NOTICE` present (source attributions) |
| Data licence register | `docs/data/DATA_LICENSING_REGISTER.md` | Present, and records a **blocking** finding |
| Third-party dependency licences | — | **ABSENT** — no scan performed |

## 3. Financial

| Document | Location | Status |
|---|---|---|
| Five-year model | `docs/fundraising/FIVE_YEAR_FINANCIAL_MODEL.md` | Present, all assumptions labelled |
| Use of funds | `docs/fundraising/USE_OF_FUNDS.md` | Present |
| Historical financials | — | **ABSENT** — no trading history |
| Bank statements | — | **ABSENT** |
| Audited accounts | — | **ABSENT** |
| Tax returns | — | **ABSENT** |
| Revenue contracts | — | **ABSENT** — no revenue |

## 4. Clinical and regulatory

| Document | Location | Status |
|---|---|---|
| Intended use matrix | `docs/clinical/INTENDED_USE.md` | Present, classification pending |
| Clinical risk management file | `docs/clinical/CLINICAL_RISK_MANAGEMENT.md` | Present, **unsigned** |
| Safety engine specification | `docs/clinical/SAFETY_ENGINE_SPECIFICATION.md` | Present |
| Medication identity specification | `docs/clinical/MEDICATION_IDENTITY_SPECIFICATION.md` | Present |
| Reconciliation specification | `docs/clinical/RECONCILIATION_SPECIFICATION.md` | Present |
| Clinical governance | `docs/clinical/CLINICAL_GOVERNANCE.md` | Present; **no roles filled** |
| Validation master plan | `docs/clinical/VALIDATION_MASTER_PLAN.md` | Present; **no study run** |
| Clinical evidence register | `docs/clinical/CLINICAL_EVIDENCE_REGISTER.md` | Present; **0 of 38 claims independently validated** |
| Incident management | `docs/clinical/INCIDENT_MANAGEMENT.md` | Present; not operating |
| Regulatory assessments (5 jurisdictions) | `docs/regulatory/` | Present; **provisional, sources unverified** |
| QMS plan | `docs/regulatory/QUALITY_MANAGEMENT_PLAN.md` | Plan only; **no QMS** |
| Privacy compliance matrix | `docs/regulatory/PRIVACY_COMPLIANCE_MATRIX.md` | Present; **4 of 32 obligations met** |
| Ethics approvals | — | **ABSENT** |
| Clinical study results | — | **ABSENT** |
| Regulatory clearances | — | **ABSENT** |

## 5. Technical

| Document | Location | Status |
|---|---|---|
| Master audit | `reports/global-platform/AUDIT.md` | Present |
| Architecture assessment | `reports/global-platform/ARCHITECTURE_ASSESSMENT.md` | Present |
| Feature inventory | `reports/global-platform/FEATURE_INVENTORY.md` | Present |
| Test results | `reports/global-platform/TEST_RESULTS.md` | Present |
| Security gap register | `reports/global-platform/SECURITY_GAP_REGISTER.md` | Present |
| Technical debt register | `reports/global-platform/TECHNICAL_DEBT_REGISTER.md` | Present |
| Clinical gap register | `reports/global-platform/CLINICAL_GAP_REGISTER.md` | Present |
| Data and licence audit | `reports/global-platform/DATA_AND_LICENCE_AUDIT.md` | Present |
| SBOM | — | **ABSENT** |
| Penetration test report | — | **ABSENT** |
| SOC 2 / ISO 27001 report | — | **ABSENT** |
| Source code | Repository | Present |
| Test coverage report | — | **ABSENT** — no coverage measurement published |

## 6. Commercial

| Document | Location | Status |
|---|---|---|
| Business model | `docs/business/BUSINESS_MODEL.md` | Present, all assumptions |
| Pricing hypotheses | `docs/business/PRICING_HYPOTHESES.md` | Present, untested |
| ICP and personas | `docs/business/ICP_AND_BUYER_PERSONAS.md` | Present, **unvalidated** |
| Customer discovery plan | `docs/business/CUSTOMER_DISCOVERY_PLAN.md` | Plan; **0 interviews** |
| Sales playbook | `docs/business/ENTERPRISE_SALES_PLAYBOOK.md` | Present, unused |
| Pipeline | — | **ABSENT — and must stay empty until real** |
| Customer contracts | — | **ABSENT** |
| Reference customers | — | **ABSENT** |
| Pilot agreements | — | **ABSENT** |

## 7. Team

| Document | Location | Status |
|---|---|---|
| Hiring plan | `docs/company/HIRING_PLAN.md` | Present |
| Founder CV | — | **ABSENT** |
| Employment agreements | — | **ABSENT** |
| ESOP plan | — | **ABSENT** — no pool exists |
| Advisor agreements | — | **ABSENT** |

---

## 8. Summary of completeness

| Category | Present | Absent | Completeness |
|---|---|---|---|
| Corporate | 2 | 7 | 22% |
| IP | 4 | 3 | 57% |
| Financial | 2 | 5 | 29% |
| Clinical/regulatory | 12 | 3 | 80% |
| Technical | 9 | 4 | 69% |
| Commercial | 5 | 4 | 56% |
| Team | 1 | 4 | 20% |
| **Total** | **35** | **30** | **54%** |

### 8.1 Reading the completeness figure

**The pattern matters more than the number.** The clinical and technical categories
are the most complete, because the engineering and governance work is real. The
corporate and team categories are nearly empty, because nothing has been
incorporated or hired.

That is a precise description of the company's actual state: **a well-documented
technical and clinical foundation with no corporate or commercial existence.** An
investor reading this index learns exactly that, which is the point.

---

## 9. Access protocol (proposed)

Not operating — no diligence is open.

| Stage | Access granted |
|---|---|
| First meeting | Executive summary, pitch narrative |
| Second meeting | Financial model, cap table scenarios, technical summary |
| Term sheet or serious diligence | Full repository access, audit registers |
| Post-term-sheet | Incorporation documents (once they exist) |

**Never shared without a mutual NDA:** the corpus curation methodology, the rule
registry contents, and any customer data (none exists).

---

## 10. The documents that will determine the outcome

Three findings in this data room decide whether an investment is possible, and all
three are stated in the documents above:

1. **The corpus is CC BY-NC-SA** — the company cannot lawfully sell
   (`docs/data/DATA_LICENSING_REGISTER.md`).
2. **No regulatory classification exists** — nobody knows what is being sold
   (`docs/regulatory/`).
3. **No clinical validation exists** — no accuracy claim can be made
   (`docs/clinical/CLINICAL_EVIDENCE_REGISTER.md`).

An investor who proceeds is betting on the founder's ability to resolve these, not
on the current state. That is the honest proposition.
