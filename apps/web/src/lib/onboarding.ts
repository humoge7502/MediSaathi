/**
 * Getting-started checklist (Phase Eight A/B, tracker P8-2) — a read-only
 * derivation of the first five setup steps from the organisation's own rows.
 *
 * Nothing here is stored: every step is recomputed from counts, organisation-
 * scoped from the principal. The response carries aggregate counts only (no
 * patient identifiers, no staff email). It is a product aid, not a clinical
 * claim and not a compliance checklist.
 */
import { db } from "@/lib/db";
import type { Principal } from "@/lib/session";

export type OnboardingStepKey = "branch" | "staff" | "patient" | "consent" | "verification";

export interface OnboardingStep {
  key: OnboardingStepKey;
  label: string;
  hint: string;
  done: boolean;
  count: number;
}

export interface OnboardingStatus {
  organizationId: string;
  steps: OnboardingStep[];
  doneCount: number;
  total: number;
  allDone: boolean;
}

export async function getOnboardingStatus(principal: Principal): Promise<OnboardingStatus> {
  const organizationId = principal.organizationId;
  const [branches, staff, patients, consents, verifications] = await Promise.all([
    db.branch.count({ where: { organizationId } }),
    db.user.count({ where: { organizationId } }),
    db.patient.count({ where: { organizationId } }),
    db.consentRecord.count({ where: { organizationId } }),
    db.prescription.count({
      where: { patientId: { not: null }, patient: { organizationId } },
    }),
  ]);

  const steps: OnboardingStep[] = [
    {
      key: "branch",
      label: "Create a branch",
      hint: "Team tab → Branches",
      done: branches > 0,
      count: branches,
    },
    {
      key: "staff",
      label: "Add a colleague",
      hint: "Team tab → Invitations",
      done: staff > 1,
      count: staff,
    },
    {
      key: "patient",
      label: "Register a patient",
      hint: "Patients tab",
      done: patients > 0,
      count: patients,
    },
    {
      key: "consent",
      label: "Record a consent decision",
      hint: "Patients tab → Consent records",
      done: consents > 0,
      count: consents,
    },
    {
      key: "verification",
      label: "Run a verification",
      hint: "Verify tab",
      done: verifications > 0,
      count: verifications,
    },
  ];
  const doneCount = steps.filter((s) => s.done).length;
  return {
    organizationId,
    steps,
    doneCount,
    total: steps.length,
    allDone: doneCount === steps.length,
  };
}
