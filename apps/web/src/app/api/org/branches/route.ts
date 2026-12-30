import { guardWith, isRefusal } from "@/lib/auth-gate";
import { bodyError, fail, ok, readJson } from "@/lib/api-helpers";
import {
  createOrgBranch,
  listOrgBranches,
  OrgBranchError,
  renameOrgBranch,
} from "@/lib/org-branches";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/org/branches — the caller organisation's branch registry (admin). */
export async function GET() {
  const gate = await guardWith("admin");
  if (isRefusal(gate)) return gate;
  try {
    return ok({ branches: await listOrgBranches(gate) });
  } catch (e) {
    if (e instanceof OrgBranchError) return fail(e.message, e.status);
    return fail("Could not load organisation branches", 500);
  }
}

/** POST /api/org/branches — create a branch. Body: { name }. */
export async function POST(req: Request) {
  const gate = await guardWith("admin");
  if (isRefusal(gate)) return gate;
  let body: { name?: unknown };
  try {
    body = await readJson<typeof body>(req);
  } catch (e) {
    return bodyError(e);
  }
  const input = body && typeof body === "object" && !Array.isArray(body) ? body : {};
  try {
    return ok({ branch: await createOrgBranch(gate, { name: input.name }) });
  } catch (e) {
    if (e instanceof OrgBranchError) return fail(e.message, e.status);
    return fail("Could not create organisation branch", 500);
  }
}

/** PATCH /api/org/branches — rename a branch. Body: { branchId, name }. */
export async function PATCH(req: Request) {
  const gate = await guardWith("admin");
  if (isRefusal(gate)) return gate;
  let body: { branchId?: unknown; name?: unknown };
  try {
    body = await readJson<typeof body>(req);
  } catch (e) {
    return bodyError(e);
  }
  const input = body && typeof body === "object" && !Array.isArray(body) ? body : {};
  try {
    return ok({ branch: await renameOrgBranch(gate, { branchId: input.branchId, name: input.name }) });
  } catch (e) {
    if (e instanceof OrgBranchError) return fail(e.message, e.status);
    return fail("Could not update organisation branch", 500);
  }
}
