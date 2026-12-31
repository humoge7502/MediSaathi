import { guardWith, isRefusal } from "@/lib/auth-gate";
import { fail, ok } from "@/lib/api-helpers";
import { ApprovalError, listApprovalRecords } from "@/lib/approvals";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/approvals?prescriptionId=… — approval receipts for one prescription
 * in the caller's organisation, each with `receiptValid` (P5-30).
 */
export async function GET(req: Request) {
  const gate = await guardWith("read");
  if (isRefusal(gate)) return gate;
  try {
    const prescriptionId = new URL(req.url).searchParams.get("prescriptionId");
    const result = await listApprovalRecords(gate, { prescriptionId });
    return ok({ ...result });
  } catch (e) {
    if (e instanceof ApprovalError) return fail(e.message, e.status);
    return fail("Approval records unavailable", 503);
  }
}
