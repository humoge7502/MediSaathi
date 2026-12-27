# PRODUCT_REQUIREMENTS — pointer to the canonical product documents

**Document ID:** PROD-PTR-001
**Date:** 2026-12-27

**Canonical product documents:** `docs/PRD.md` (product requirements) and
`docs/product/PRODUCT_STRATEGY.md` (strategy). This file exists so the mandated
path resolves; it adds no new requirement.

**Current product, stated plainly.** The build is a consumer-shaped, single-patient
medication-safety and adherence web app (Next.js) plus a FastAPI verification
service. The B2B CareOps capabilities the mandate calls for — organisations,
branches, staff invitations, role-based navigation, pharmacist review workflow,
institution-level reporting, secure exports, subscription/billing — are **not
built** (`docs/MASTER_EXECUTION_TRACKER.md` Phases Five/Eight/Nine).

**Non-negotiables that bind any requirement here:** the deterministic engine is
the only source of a safety verdict; the AI never decides safety; the H-09
population gate refuses before any finding; the licence-approval gate fails a
commercial build while 7 of 8 clinical datasets are blocked; no claim of clinical
validation or regulatory approval may be made (`docs/CLINICAL_INTENDED_USE.md`,
`docs/RELEASE_READINESS.md`).
