import { ok, fail, audit, readJson, bodyError } from "@/lib/api-helpers";
import { runCopilotEval, EVAL_CASES, type EvalOutcome } from "@/lib/ai/evals";
import { makeRunGuard } from "@/lib/run-guard";
import { guardWith, isRefusal } from "@/lib/auth-gate";
import type { Principal } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** One guard per process — see the law in `@/lib/run-guard`. */
const guard = makeRunGuard<EvalOutcome>();

/** How long a finished run answers for. 2 minutes is a judgement, not a
 *  constant of nature: it is long enough that a page refresh, a second tab or
 *  an impatient double-click costs nothing, and short enough that a reviewer
 *  who is genuinely iterating on the knowledge base sees the new numbers
 *  without hunting for a flag. */
const reuseWindowMs = () => {
  // Not `Number(env) || 120_000`: that reads an explicit `0` — "no window, run
  // every time" — as if it were unset, and silently keeps the default. But `""`
  // is the opposite hazard: a set-but-empty variable is `""`, `Number("")` is a
  // legal `0`, and a blank line in an operator's `.env` would then run the
  // 70-case suite (up to 70 rubric-judge calls plus up to 34 grounded-generation
  // calls) on every request. Blank is unset; a written `0` is `0`.
  const raw = process.env.MEDISAATHI_EVAL_REUSE_MS?.trim();
  if (raw === "") return 120_000;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 120_000;
};

/** GET /api/evals — the labeled case set (without running it). Public: it
 *  returns the published case list, no patient data and no model spend. */
export async function GET() {
  return ok({
    cases: EVAL_CASES.map((c) => ({ id: c.id, question: c.question, expect: c.expect })),
    n: EVAL_CASES.length,
    reuseMs: reuseWindowMs(),
  });
}

/**
 * POST /api/evals — run the full evaluation suite (copilot + rubric judge).
 * Body: { force?: boolean }. Concurrent calls join the run already in flight;
 * a call inside the reuse window is served the previous run and told so.
 *
 * THREAT T14: this is the one route that spends real model budget — the
 * 70-case suite makes up to 34 generation calls plus one rubric-judge call per
 * case (70), sequentially, inside the 300 s function budget. The run guard bounds how
 * *often* that cost is paid, but it never bounded *who* may pay it. It is now
 * an `admin` action: the capability table in `@/lib/auth-gate` is a provisional
 * engineering default (HRD-18), so the choice of role is reviewable rather than
 * implied by the absence of a check. GET stays open because it only lists the
 * labeled cases.
 */
export interface EvalsPostDeps {
  /** Direct-handler test seam; production uses `guardWith("admin")`. */
  authorize?: () => Promise<Principal | Response>;
  /** Direct-handler test seam; production uses `runCopilotEval`. */
  runEval?: () => Promise<EvalOutcome>;
  /** Direct-handler test seam; production uses the real audit writer. */
  audit?: typeof audit;
}

export async function POST(req: Request, _context?: unknown, deps: EvalsPostDeps = {}): Promise<Response> {
  const runEval = deps.runEval ?? runCopilotEval;
  const recordAudit = deps.audit ?? audit;

  // Authenticate and authorise BEFORE reading the body: an anonymous caller
  // must not be able to make this handler allocate a buffer or reach a model.
  // The optional dependency is the direct-handler test seam only; production
  // always takes the real gate below.
  const principal = deps.authorize ? await deps.authorize() : await guardWith("admin");
  if (isRefusal(principal)) return principal;

  let body: { force?: boolean };
  try {
    body = await readJson<{ force?: boolean }>(req);
  } catch (e) {
    return bodyError(e);
  }

  const reuseMs = reuseWindowMs();
  const force = body.force === true;

  let outcome;
  try {
    outcome = await guard.run(runEval, { reuseMs, force });
  } catch (e) {
    // Never rethrow: an unhandled error here is a 500 carrying a stack trace
    // from the model client, and it would leave the caller guessing whether
    // anything was billed.
    console.error("evals.POST failed", e);
    await recordAudit(
      "evals.failed",
      { error: e instanceof Error ? e.name : "unknown" },
      { organizationId: principal.organizationId, actorId: principal.userId },
    );
    return fail("The evaluation suite did not complete. Nothing was recorded as a result.", 500);
  }

  await recordAudit(
    "evals.run",
    {
      n: outcome.value.rows.length,
      typeAccuracy: outcome.value.means.typeAccuracy,
      source: outcome.source,
    },
    { organizationId: principal.organizationId, actorId: principal.userId },
  );
  return ok({
    ...outcome.value,
    run: { source: outcome.source, ageMs: outcome.ageMs, reuseMs, launches: guard.launches },
  });
}
