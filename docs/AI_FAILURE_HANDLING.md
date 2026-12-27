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

## 4. Failure logging with privacy

- Eval/copilot failures are recorded as counts/status (no raw patient text
  padded into logs). Error paths avoid echoing patient content.

## 5. Honest gaps

- No model-version tracking, so a behaviour change cannot be tied to a model change.
- Failure rates and alerting are **not monitored centrally** (`docs/THREAT_MODEL.md` T15).
- Emergency-escalation wording has not been clinically reviewed.
