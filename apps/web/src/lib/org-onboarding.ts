/**
 * Organisation registration — the self-service front door (Phase Eight A/B,
 * tracker P8-1).
 *
 * A new clinic creates its organization and its first owner account in one
 * public call. Everything a later administrator does (invite staff, set up
 * branches, add patients) hangs off the organisation + owner created here.
 *
 * What this is and is not:
 *  - Public by necessity: the caller has no account yet. The route sits under
 *    the `/api/auth/` allowlist; the proxy's same-origin mutation check and its
 *    dedicated register rate bucket (see `src/proxy.ts`) still guard it.
 *  - It creates exactly two rows in one transaction: the organisation and one
 *    `owner` user with a scrypt password hash. No patient, no demo data, no
 *    branch (branch setup is a normal admin action afterwards), no billing.
 *  - It does NOT prove the email belongs to anyone (no email delivery exists in
 *    this build) and it does NOT record consent — stated here so the absence is
 *    not mistaken for a control.
 *  - Duplicate emails are refused 409. The response never reveals a password or
 *    the session token in the database row, and the audit row carries the org
 *    name, never the credential.
 */
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { audit } from "@/lib/api-helpers";
import { normalizeEmail } from "@/lib/email";
import { hashPassword, passwordProblemForEmail } from "@/lib/password";
import { createSession } from "@/lib/session";

export const ORGANISATION_NAME_MAX = 120;

export interface RegisteredOrganisation {
  user: { id: string; email: string; role: string };
  organizationId: string;
  token: string;
  expiresAt: string;
}

export class OrgOnboardingError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "OrgOnboardingError";
    this.status = status;
  }
}

export async function registerOrganisation(input: {
  organizationName: unknown;
  email: unknown;
  password: unknown;
}): Promise<RegisteredOrganisation> {
  const organizationName =
    typeof input.organizationName === "string" ? input.organizationName.trim() : "";
  if (organizationName.length < 1 || organizationName.length > ORGANISATION_NAME_MAX) {
    throw new OrgOnboardingError(
      `Organisation name is required (max ${ORGANISATION_NAME_MAX} characters)`,
      400,
    );
  }
  if (/[\u0000-\u001f\u007f]/.test(organizationName)) {
    throw new OrgOnboardingError("Organisation name contains unsupported control characters", 400);
  }

  const email = normalizeEmail(input.email);
  if (!email) throw new OrgOnboardingError("A valid email is required", 400);

  if (typeof input.password !== "string") {
    throw new OrgOnboardingError("Password is required", 400);
  }
  const problem = passwordProblemForEmail(input.password, email);
  if (problem) throw new OrgOnboardingError(problem, 400);

  // Refuse a duplicate before hashing (the hash costs ~100 ms) and again on
  // the unique constraint inside the transaction for the concurrent case.
  const existing = await db.user.findUnique({ where: { email }, select: { id: true } });
  if (existing) throw new OrgOnboardingError("That email cannot be used to register", 409);

  const passwordHash = await hashPassword(input.password);
  let user: { id: string; email: string; role: string; organizationId: string };
  try {
    user = await db.$transaction(async (tx) => {
      const organization = await tx.organization.create({
        data: { name: organizationName },
        select: { id: true },
      });
      return tx.user.create({
        data: { organizationId: organization.id, email, passwordHash, role: "owner" },
        select: { id: true, email: true, role: true, organizationId: true },
      });
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      throw new OrgOnboardingError("That email cannot be used to register", 409);
    }
    throw e;
  }

  const session = await createSession(user.id);
  await audit(
    "org.registered",
    { organizationName, role: user.role },
    { organizationId: user.organizationId, actorId: user.id },
  );
  return {
    user: { id: user.id, email: user.email, role: user.role },
    organizationId: user.organizationId,
    token: session.token,
    expiresAt: session.expiresAt.toISOString(),
  };
}
