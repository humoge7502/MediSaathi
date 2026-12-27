# REGULATORY_HUMAN_DECISIONS — what only a qualified regulatory professional can decide

**Document ID:** REG-HRD-001
**Date:** 2026-12-27
**Authority:** a qualified regulatory professional + founder
**Status:** all **not made**

> This is a task-focused view of `docs/HUMAN_REQUIRED_DECISIONS.md` (HRD-13,
> HRD-14). No decision here is approved; engineering prepares evidence only.

| # | Decision | Why only a professional can decide | Evidence available | Open status |
|---|---|---|---|---|
| R-1 (=HRD-13) | Under India's MDR-2017 (and CDSCO's medical-device-software guidance), is MediSaathi a medical device, and in which risk class? | Classification is a regulatory determination applied per function | Function-by-function enumeration in `docs/clinical/INTENDED_USE.md` and `docs/regulatory/INDIA_REGULATORY_ASSESSMENT.md` (classification left blank) | **Not made** |
| R-2 (=HRD-14) | Classification / pathway in US, EU, UK, Singapore | Four separate jurisdictions | `docs/regulatory/{US,UK,EU,SINGAPORE}_REGULATORY_ASSESSMENT.md` (preparation only) | **Not made** |
| R-3 | Confirm the current text of CDSCO Medical Device Software guidance dated 21 July 2026 | Needs the primary source, not a summary | Not yet fetched (tracker P4-4) | **Not done** |
| R-4 | Regulatory claims that may be made publicly | Must match actual status | Current status: **none** — see `docs/RELEASE_READINESS.md` | **Not made** |
| R-5 | Whether/when a QMS (ISO 13485-style) is required and operated | Depends on classification and market | `docs/regulatory/QUALITY_MANAGEMENT_PLAN.md` is a plan, not a certified QMS | **Not made** |

**What engineering can proceed with autonomously:** keep the architecture
documented and traceable (versioned rules, provenance, change control,
audit trail) so a future assessment has evidence — without claiming that this
constitutes approval.
