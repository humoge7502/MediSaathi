# CLINICAL_INTENDED_USE — pointer to the canonical statement

**Document ID:** CLIN-PTR-001
**Date:** 2026-12-27

**The canonical intended-use statement is `docs/clinical/INTENDED_USE.md`
(CLIN-001).** That document is the authority; this file exists so the mandated
path resolves and adds nothing new.

In one paragraph: MediSaathi is a medication-safety and care-coordination
software platform for licensed healthcare professionals (physicians,
pharmacists, nurses) and, in a restricted mode, patients and nominated
caregivers. It converts prescription content into candidate identities, asks a
human to confirm them, screens the confirmed list for interactions,
contraindications, duplicates and daily dose limits against a versioned,
source-attributed corpus, shows provenance, and supports adherence scheduling
and caregiver coordination.

**Proposed intended population:** adults. **Paediatric, neonatal, pregnancy,
lactation and renal/hepatic impairment are out of scope for the current build**
— enforced on 2026-12-27 by a fail-closed population gate in both tiers
(`apps/api/app/safety/population.py`, `apps/web/src/lib/safety/population.ts`)
whose boundary is an engineering default awaiting clinical approval (HRD-10).

**No regulatory classification or clinical validation exists.** Any reader
taking this as approval has misread it.
