# AI_FAILURE_HANDLING — what happens when the model is unavailable or wrong

**Document ID:** AI-FAIL-001
**Version:** 1.0
**Date:** 2026-12-27

> Principle: a model failure must never become a safety verdict. The
> deterministic engine decides; if the model cannot read, the system refuses or
> queues for human confirmation rather than guessing.

## 1. Outbound failure / unavailability

| Mechanism | Where | Behaviour |
|---|---|---|
| Kill switch | `MEDISAATHI_DISABLE_MODEL_EGRESS=1` | hard-disables every outbound model call |
| Circuit breaker | `apps/web/src/lib/ai/breaker.ts` (`modelBreaker`, threshold 3 consecutive failures, cooldown 30 s) | fails fast instead of hammering the provider |
| Copilot outage labelling | `copilot.ts` | a distinct `service_unavailable` kind — NOT reported as "low retrieval confidence" |
| API vision | `apps/api/app/vision.py` | key-gated; without a key returns 503 with a reason; perception failure refuses (never invents a prescription) |

## 2. Low-confidence or refused perception

- Confidence gate: below-threshold fields → confirm queue or refusal
  (`verdict.py`, `engine.ts`).
- Unresolvable / unknown medication → explicit `UNKNOWN`, never silence.
- Population gate (H-09) → refusal before any finding.

## 3. Wrong or ungrounded answer

- Copilot answers grounded in retrieved knowledge chunks; citation verification;
  retrieval threshold with refusal below it; scope refusal for off-scope questions.
- The copilot never sets a safety verdict — it explains findings the
  deterministic engine produced.

## 4. Failure logging with privacy (implemented 2026-12-28)

- A model-call failure in **copilot** or **prescription extraction** writes one
  `AiFailureEvent` row. The record is an **allowlist**, not a redaction pass:
  `organizationId` (nullable), `stage` (`extraction` / `copilot` / `evals`),
  `provider` (default `zai`), `model` (the pattern-safe `MEDISAATHI_AI_MODEL`
  label when configured), `errorName` and `errorCode` (pattern-checked; an error
  name carrying text becomes the generic `Error`), `breakerState`, and a bounded
  `latencyMs`. **No prompt, question, answer, prescription text or provider
  response body is accepted** — extra properties on the input object are
  ignored, and the input type has no content field.
- `recordAiFailure` swallows its own write errors: a logging failure must never
  change a safety path or break the deterministic fallback. The caught write
  error is not logged (it could carry provider text). `listAiFailures` reads
  the bucket for one organisation (or the unattributed `null` bucket).
- Source: `src/lib/ai/failure-log.ts`; call sites: the model-call `catch` in
  `src/lib/ai/copilot.ts` (`answerCopilot`, org id passed from `/api/copilot`)
  and in `src/lib/ai/extraction.ts` (`extractPrescriptionLines(text, orgId?)`,
  org id passed from `/api/verify`). Tests: `apps/web/tests/ai-failure-log.test.ts`
  (11 tests / 47 assertions).
- Eval/copilot failures also remain recorded as counts/status elsewhere; error
  paths avoid echoing patient content.

## 5. Honest gaps

- Model pinning is required at runtime, but no populated deployment register
  exists: `MEDISAATHI_AI_MODEL` is now a required, pattern-checked identifier
  sent as the explicit request `model`; the deployed model's version/hash,
  provider contract and prompt/eval mapping are not recorded. A behaviour
  change cannot yet be tied to a recorded deployed model hash beyond the
  operator's identifier.
- Failure rates and alerting are **not monitored centrally**
  (`docs/THREAT_MODEL.md` T15): events are stored and there is a read-only
  org-scoped admin API and Team panel section (2026-12-28), but no dashboard,
  threshold alert or retention policy.
- Logging of model failures via the web tier does not cover the FastAPI
  perception tier's internal counters; no shared correlation id across tiers.
- Emergency-escalation wording has not been clinically reviewed.
