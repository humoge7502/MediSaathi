# PRIVACY_ARCHITECTURE — pointer to the canonical document

**Document ID:** PRIV-PTR-001
**Date:** 2026-12-27

**The canonical privacy architecture is
`docs/global-platform/PRIVACY_ARCHITECTURE.md`.** This file exists so the
mandated path resolves and adds nothing new.

What it establishes: the data inventory and flow, the model-provider boundary
(what must never be sent), consent and lawful basis, data-subject rights, and
the conflict between erasure and the audit trail that must be resolved before a
deletion workflow can exist. **No privacy compliance claim is made** — no
consent policy, retention schedule or data-protection impact assessment has been
approved.

Open privacy decisions remain in `docs/HUMAN_REQUIRED_DECISIONS.md`; retention
and deletion workflows are **not implemented** (tracker P3-5). Since 2026-12-31 a
**read-only** data-age inventory exists (`tools/retention_report.py`, tracker
P3-18, `docs/DATA_RETENTION.md`) — it deletes nothing and applies no schedule.
