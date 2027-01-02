import { db } from "@/lib/db";
import { ok, fail, audit, readJson, bodyError } from "@/lib/api-helpers";
import { answerCopilot } from "@/lib/ai/copilot";
import { scopeFor } from "@/lib/session";
import { guardWith, isRefusal } from "@/lib/auth-gate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** GET /api/copilot — knowledge-base stats for the UI. */
export async function GET() {
  // SEC-001: even the knowledge-base counts describe a licensed corpus.
  const gate = await guardWith("read");
  if (isRefusal(gate)) return gate;

  const { KNOWLEDGE } = await import("@/lib/ai/knowledge");
  return ok({ chunks: KNOWLEDGE.length, sources: [...new Set(KNOWLEDGE.map((k) => k.source))] });
}

/**
 * POST /api/copilot — grounded Q&A.
 * Body: { question, history?: [{role, content}] }
 * The user's active plan molecules are attached as retrieval context.
 */
export async function POST(req: Request) {
  // SEC-001 / SEC-012: the copilot answers questions about a named patient's
  // regimen. Authenticate BEFORE reading the body, so an unauthenticated caller
  // cannot use this endpoint as a free model proxy or a prompt-injection probe.
  const gate = await guardWith("read");
  if (isRefusal(gate)) return gate;

  let body: { question?: string; history?: { role: "user" | "assistant"; content: string }[] };
  try {
    body = await readJson<typeof body>(req);
  } catch (e) {
    return bodyError(e);
  }

  // Unauthenticated input, and both fields are walked with string methods one
  // layer down (the prompt builder slices the history) — so narrow at the edge.
  const question = (typeof body.question === "string" ? body.question : "").trim();
  if (!question) return fail("question is required");
  const history = Array.isArray(body.history)
    ? body.history.filter((m) => m && typeof m.content === "string" && (m.role === "user" || m.role === "assistant"))
    : undefined;

  // Retrieval context only ever comes from the caller's own organisation
  // (SEC-002). The previous query took whichever active plan came back first,
  // so on a shared instance the copilot would answer questions about another
  // clinic's regimen — a disclosure, not merely a wrong answer.
  const principal = gate;
  const scope = await scopeFor(principal);
  const plan = scope
    ? await db.therapyPlan.findFirst({
        where: { patientId: scope.id, status: "active" },
        include: { medications: true },
      })
    : null;
  const activeMolecules = [...new Set((plan?.medications ?? []).flatMap((m) => m.molecule.split("+").map((s) => s.trim())))];

  const res = await answerCopilot({ question, activeMolecules, history, organizationId: principal.organizationId });

  await audit(
    "copilot.query",
    { kind: res.kind, latencyMs: res.latencyMs },
    { organizationId: principal.organizationId, actorId: principal.userId },
  );
  return ok(res);
}
