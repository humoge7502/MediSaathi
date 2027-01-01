"use client";

/**
 * Team panel — staff invitations (Phase Five A/B).
 *
 * Administrators create an invitation for an email + role; the API returns a
 * one-time link that this panel shows ONCE (the token is never stored raw and
 * cannot be re-read). Pending invitations can be revoked. There is no email
 * delivery — the admin sends the link out-of-band.
 *
 * Capability: the underlying routes require `admin`; a read-only role sees the
 * API's 403 message through AlertLine. This panel is a writer, so it follows
 * the status-message law: success via StatusLine, failures via AlertLine, no
 * raw aria-live regions, and a skeleton (not prose) while the first load runs.
 */
import { useCallback, useEffect, useState } from "react";
import { api, post } from "@/lib/client";
import { ROLES } from "@/lib/roles";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton, SkeletonCard, SkeletonHeading, SkeletonRows } from "@/components/ui/skeleton";
import { AlertLine, StatusLine } from "@/components/ui/status-line";
import { BillingOverviewPanel } from "@/components/app/billing-overview";
import { ReviewerWorkloadPanel } from "@/components/app/reviewer-workload";

interface Invitation {
  id: string;
  email: string;
  role: string;
  status: "pending" | "accepted" | "revoked" | "expired";
  createdAt: string;
  expiresAt: string;
  acceptedAt: string | null;
  revokedAt: string | null;
  invitedById: string | null;
}

interface AuditEvent {
  id: string;
  actorId: string | null;
  action: string;
  createdAt: string;
}

interface AiFailure {
  id: string;
  stage: string;
  provider: string;
  model: string | null;
  errorName: string;
  errorCode: string | null;
  breakerState: string | null;
  latencyMs: number;
  createdAt: string;
}

interface StaffMember {
  id: string;
  email: string;
  role: string;
  disabledAt: string | null;
  isSelf: boolean;
  branchId: string | null;
  branchName: string | null;
}

interface OrgBranch {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  staffCount: number;
  patientCount: number;
}

interface OnboardingStep {
  key: string;
  label: string;
  hint: string;
  done: boolean;
  count: number;
}

interface FeatureFlagView {
  key: string;
  state: string;
  description: string;
  defaultEnabled: boolean;
  enabled: boolean;
  overridden: boolean;
  updatedById: string | null;
  updatedByRole: string | null;
  updatedAt: string | null;
}

interface OnboardingStatus {
  organizationId: string;
  steps: OnboardingStep[];
  doneCount: number;
  total: number;
  allDone: boolean;
}

async function fetchTeamData() {
  const [r, auditData, aiData, staffData, settingsData, branchesData] = await Promise.all([
    api<{ invitations: Invitation[] }>("/api/staff/invitations"),
    api<{ events: AuditEvent[] }>("/api/audit?limit=20"),
    api<{ failures: AiFailure[] }>("/api/ai/failures?limit=20"),
    api<{ staff: StaffMember[]; canManage: boolean }>("/api/staff/users"),
    api<{ organization: { id: string; name: string } }>("/api/org/settings"),
    api<{ branches: OrgBranch[] }>("/api/org/branches"),
  ]);
  return {
    invitations: r.invitations,
    auditEvents: auditData.events,
    aiFailures: aiData.failures,
    staff: staffData.staff,
    canManage: staffData.canManage,
    organizationName: settingsData.organization.name,
    branches: branchesData.branches,
  };
}

export function TeamPanel() {
  const [invitations, setInvitations] = useState<Invitation[] | null>(null);
  const [auditEvents, setAuditEvents] = useState<AuditEvent[] | null>(null);
  const [aiFailures, setAiFailures] = useState<AiFailure[] | null>(null);
  const [staffMembers, setStaffMembers] = useState<StaffMember[] | null>(null);
  const [canManageStaff, setCanManageStaff] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<string>("clinician");
  const [busy, setBusy] = useState(false);
  const [inviteLink, setInviteLink] = useState<string | null>(null);
  const [resetEmail, setResetEmail] = useState("");
  const [resetLink, setResetLink] = useState<string | null>(null);
  const [resetBusy, setResetBusy] = useState(false);
  const [staffBusy, setStaffBusy] = useState(false);
  const [orgNameDraft, setOrgNameDraft] = useState("");
  const [orgNameBusy, setOrgNameBusy] = useState(false);
  const [branches, setBranches] = useState<OrgBranch[] | null>(null);
  const [branchName, setBranchName] = useState("");
  const [branchBusy, setBranchBusy] = useState(false);
  // P8-2 getting-started checklist (derived from row counts, separate fetch).
  const [onboarding, setOnboarding] = useState<OnboardingStatus | null>(null);
  const [onboardingFailed, setOnboardingFailed] = useState(false);
  // P5-34 feature flags card: admin-only, separate fetch so a non-admin (403)
  // simply does not see the card instead of losing the whole Team tab.
  const [flags, setFlags] = useState<FeatureFlagView[] | null>(null);
  const [flagBusy, setFlagBusy] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const data = await fetchTeamData();
      setInvitations(data.invitations);
      setAuditEvents(data.auditEvents);
      setAiFailures(data.aiFailures);
      setStaffMembers(data.staff);
      setCanManageStaff(data.canManage);
      setOrgNameDraft(data.organizationName);
      setBranches(data.branches);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load team data");
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchTeamData()
      .then((data) => {
        if (cancelled) return;
        setInvitations(data.invitations);
        setAuditEvents(data.auditEvents);
        setAiFailures(data.aiFailures);
        setStaffMembers(data.staff);
        setCanManageStaff(data.canManage);
        setOrgNameDraft(data.organizationName);
        setBranches(data.branches);
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "Could not load team data");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    api<OnboardingStatus>("/api/onboarding")
      .then((r) => {
        if (!cancelled) setOnboarding(r);
      })
      .catch(() => {
        if (!cancelled) setOnboardingFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    api<{ flags: FeatureFlagView[] }>("/api/feature-flags")
      .then((r) => {
        if (!cancelled) setFlags(r.flags);
      })
      .catch(() => {
        if (!cancelled) setFlags(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function toggleFlag(key: string, enabled: boolean) {
    setFlagBusy(key);
    setNotice(null);
    setError(null);
    try {
      await post("/api/feature-flags", { key, enabled });
      setNotice(`Feature flag ${key} ${enabled ? "enabled" : "disabled"}.`);
      const r = await api<{ flags: FeatureFlagView[] }>("/api/feature-flags");
      setFlags(r.flags);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update the feature flag");
    } finally {
      setFlagBusy(null);
    }
  }

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    setError(null);
    setInviteLink(null);
    try {
      const r = await post<{ invitation: Invitation; token: string }>("/api/staff/invitations", {
        email: email.trim(),
        role,
      });
      // Shown once; the server only stores the SHA-256 of the token.
      setInviteLink(`${window.location.origin}/invite/${r.token}`);
      setNotice("Invitation created. The one-time link is shown below — it cannot be shown again.");
      setEmail("");
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create the invitation");
    } finally {
      setBusy(false);
    }
  }

  async function revoke(id: string) {
    setBusy(true);
    setNotice(null);
    setError(null);
    try {
      await post("/api/staff/invitations/revoke", { invitationId: id });
      setNotice("Invitation revoked.");
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not revoke the invitation");
    } finally {
      setBusy(false);
    }
  }

  async function issueReset(e: React.FormEvent) {
    e.preventDefault();
    setResetBusy(true);
    setNotice(null);
    setError(null);
    setResetLink(null);
    try {
      const r = await post<{ reset: { id: string; expiresAt: string }; token: string }>(
        "/api/staff/password-resets",
        { email: resetEmail.trim() },
      );
      setResetLink(`${window.location.origin}/reset/${r.token}`);
      setNotice("Password reset link created. The one-time link is shown below and expires in 30 minutes.");
      setResetEmail("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create the reset link");
    } finally {
      setResetBusy(false);
    }
  }

  async function changeStaffRole(userId: string, nextRole: string) {
    setStaffBusy(true);
    setNotice(null);
    setError(null);
    try {
      await post("/api/staff/users/role", { userId, role: nextRole });
      setNotice("Staff role updated. Existing sessions for that account were revoked.");
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update the staff role");
    } finally {
      setStaffBusy(false);
    }
  }

  async function saveOrgName(e: React.FormEvent) {
    e.preventDefault();
    if (!orgNameDraft.trim()) return;
    setOrgNameBusy(true);
    setNotice(null);
    setError(null);
    try {
      const r = await post<{ organization: { id: string; name: string } }>("/api/org/settings", {
        name: orgNameDraft.trim(),
      });
      setOrgNameDraft(r.organization.name);
      setNotice("Organisation name updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update the organisation name");
    } finally {
      setOrgNameBusy(false);
    }
  }

  async function createBranch(e: React.FormEvent) {
    e.preventDefault();
    if (!branchName.trim()) return;
    setBranchBusy(true);
    setNotice(null);
    setError(null);
    try {
      await post<{ branch: OrgBranch }>("/api/org/branches", { name: branchName.trim() });
      setBranchName("");
      setNotice("Branch created.");
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create the branch");
    } finally {
      setBranchBusy(false);
    }
  }

  async function changeStaffBranch(userId: string, branchId: string) {
    setStaffBusy(true);
    setNotice(null);
    setError(null);
    try {
      await post("/api/org/branches/staff", { userId, branchId: branchId || null });
      setNotice(branchId ? "Staff branch updated." : "Staff member unassigned from a branch.");
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update the staff member's branch");
    } finally {
      setStaffBusy(false);
    }
  }

  async function toggleStaffDisabled(member: StaffMember) {
    const disable = member.disabledAt === null;
    setStaffBusy(true);
    setNotice(null);
    setError(null);
    try {
      await post("/api/staff/users/status", { userId: member.id, disabled: disable });
      setNotice(
        disable
          ? "Staff account deactivated. Existing sessions were revoked."
          : "Staff account reactivated. The colleague can sign in again.",
      );
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update the staff account");
    } finally {
      setStaffBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <SkeletonCard className="flex items-end justify-between gap-4">
          <div className="max-w-3xl space-y-2">
            <Skeleton className="h-2.5 w-40" />
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-4/5" />
          </div>
        </SkeletonCard>
        <SkeletonCard>
          <SkeletonHeading />
          <SkeletonRows count={3} />
        </SkeletonCard>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="vy-hairline-card p-5">
        <p className="vy-eyebrow">Team</p>
        <p className="mt-1 max-w-3xl text-xs text-muted-foreground">
          Invite colleagues to this organisation. Each invitation is a one-time link for a specific email and role; the
          link is shown once and expires after seven days. Only administrators can invite, and only an owner may invite
          another owner. There is no email delivery — send the link through a trusted channel yourself.
        </p>
        <div className="mt-3 flex flex-col">
          <StatusLine text={notice} />
          <AlertLine text={error} />
        </div>
      </div>

      <section aria-label="Getting started" className="vy-hairline-card p-5">
        <h2 className="vy-serif text-lg">Getting started</h2>
        <p className="mt-1 max-w-3xl text-xs text-muted-foreground">
          The first setup steps for a new organisation, derived from your organisation&apos;s own records. Counts are
          aggregate; nothing here is a clinical or compliance claim.
        </p>
        {onboardingFailed ? (
          <p className="mt-3 text-xs text-muted-foreground">Checklist is unavailable right now.</p>
        ) : onboarding === null ? (
          <div className="mt-3 space-y-2" aria-busy="true">
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-4/5" />
          </div>
        ) : (
          <>
            <p className="mt-2 text-xs text-muted-foreground">
              {onboarding.doneCount} of {onboarding.total} steps done
              {onboarding.allDone ? " — your organisation is set up." : "."}
            </p>
            <ul className="mt-2 space-y-1 text-xs">
              {onboarding.steps.map((step) => (
                <li
                  key={step.key}
                  className="flex flex-wrap items-center justify-between gap-2 border-b pb-1 last:border-0 last:pb-0"
                >
                  <span className="font-medium">{step.label}</span>
                  <span className="text-muted-foreground">
                    {step.done ? `Done · ${step.count}` : `To do · ${step.hint}`}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <form onSubmit={saveOrgName} className="vy-hairline-card space-y-3 p-5">
        <div>
          <h2 className="vy-serif text-lg">Organisation settings</h2>
          <p className="mt-1 max-w-3xl text-xs text-muted-foreground">
            The name shown for this organisation. Only an administrator can change it.
          </p>
        </div>
        {!canManageStaff && (
          <p className="text-xs text-muted-foreground">
            Sign in as an administrator to change the organisation name.
          </p>
        )}
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[14rem] flex-1">
            <label htmlFor="org-name" className="text-xs font-medium">
              Organisation name
            </label>
            <input
              id="org-name"
              type="text"
              maxLength={120}
              value={orgNameDraft}
              onChange={(e) => setOrgNameDraft(e.target.value)}
              disabled={!canManageStaff || orgNameBusy}
              className="mt-1 w-full rounded-full border bg-background px-3 py-1.5 text-xs outline-none focus:ring-2 focus:ring-[color:var(--ring)] disabled:opacity-40"
            />
          </div>
          <button
            type="submit"
            disabled={!canManageStaff || orgNameBusy || !orgNameDraft.trim()}
            className="rounded-full px-4 py-1.5 text-xs font-semibold text-white transition-transform hover:scale-[1.02] disabled:opacity-40"
            style={{ background: "var(--vy-pine)" }}
          >
            {orgNameBusy ? "Saving…" : "Save organisation name"}
          </button>
        </div>
      </form>

      <section aria-labelledby="org-branches-heading" className="vy-hairline-card space-y-3 p-5">
        <div>
          <h2 id="org-branches-heading" className="vy-serif text-lg">
            Branches
          </h2>
          <p className="mt-1 max-w-3xl text-xs text-muted-foreground">
            Organisation branch registry (admin-only). Assign a staff member to a branch from the Staff members
            list; patient assignment is API-only for now, and branch-scoped access is not built yet.
          </p>
        </div>
        {(branches ?? []).length === 0 ? (
          <p className="text-xs text-muted-foreground">No branches yet.</p>
        ) : (
          <ul className="space-y-1 text-sm" aria-label="Organisation branches">
            {(branches ?? []).map((branch) => (
              <li key={branch.id} className="border-b py-1.5 text-xs last:border-0">
                {branch.name}
                <span className="ml-2 text-muted-foreground">
                  {branch.staffCount} staff · {branch.patientCount} patients
                </span>
              </li>
            ))}
          </ul>
        )}
        <form onSubmit={createBranch} className="flex flex-wrap items-end gap-3">
          <div className="min-w-[14rem] flex-1">
            <label htmlFor="branch-name" className="text-xs font-medium">
              Branch name
            </label>
            <input
              id="branch-name"
              type="text"
              maxLength={80}
              value={branchName}
              onChange={(e) => setBranchName(e.target.value)}
              disabled={!canManageStaff || branchBusy}
              className="mt-1 w-full rounded-full border bg-background px-3 py-1.5 text-xs outline-none focus:ring-2 focus:ring-[color:var(--ring)] disabled:opacity-40"
            />
          </div>
          <button
            type="submit"
            disabled={!canManageStaff || branchBusy || !branchName.trim()}
            className="rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors hover:bg-secondary disabled:opacity-40"
          >
            {branchBusy ? "Adding…" : "Add branch"}
          </button>
        </form>
      </section>

      <form onSubmit={create} className="vy-hairline-card space-y-3 p-5">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[14rem] flex-1">
            <label htmlFor="invite-email" className="text-xs font-medium">
              Email
            </label>
            <input
              id="invite-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="colleague@clinic.example"
              className="mt-1 w-full rounded-full border bg-background px-3 py-1.5 text-xs outline-none focus:ring-2 focus:ring-[color:var(--ring)]"
            />
          </div>
          <div>
            <label htmlFor="invite-role" className="text-xs font-medium">
              Role
            </label>
            <select
              id="invite-role"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className="mt-1 rounded-full border bg-background px-3 py-1.5 text-xs outline-none focus:ring-2 focus:ring-[color:var(--ring)]"
            >
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            disabled={busy || !email.trim()}
            className="rounded-full px-4 py-1.5 text-xs font-semibold text-white transition-transform hover:scale-[1.02] disabled:opacity-40"
            style={{ background: "var(--vy-pine)" }}
          >
            Create invitation
          </button>
        </div>
      </form>

      {inviteLink && (
        <div className="vy-hairline-card p-5">
          <label htmlFor="invite-link" className="text-xs font-medium">
            One-time invitation link
          </label>
          <input
            id="invite-link"
            readOnly
            value={inviteLink}
            onFocus={(e) => e.currentTarget.select()}
            className="mt-1 w-full rounded-lg border bg-background px-3 py-2 font-mono text-xs outline-none focus:ring-2 focus:ring-[color:var(--ring)]"
          />
          <p className="mt-1 text-[11px] text-muted-foreground">
            Send this link to the colleague through a trusted channel. It is not stored and cannot be shown again.
          </p>
        </div>
      )}

      <section aria-label="Password reset" className="vy-hairline-card space-y-3 p-5">
        <div>
          <h2 className="vy-serif text-lg">Password reset</h2>
          <p className="mt-1 max-w-3xl text-xs text-muted-foreground">
            Issue a one-time reset link for a colleague who cannot sign in. This immediately signs them out of existing
            sessions; only an owner may reset an owner account. There is no email delivery — share the link through a
            trusted channel yourself. The link expires after 30 minutes and works once.
          </p>
        </div>
        <form onSubmit={issueReset} className="flex flex-wrap items-end gap-3">
          <div className="min-w-[14rem] flex-1">
            <label htmlFor="reset-email" className="text-xs font-medium">
              Reset email
            </label>
            <input
              id="reset-email"
              type="email"
              required
              value={resetEmail}
              onChange={(e) => setResetEmail(e.target.value)}
              placeholder="colleague@clinic.example"
              className="mt-1 w-full rounded-full border bg-background px-3 py-1.5 text-xs outline-none focus:ring-2 focus:ring-[color:var(--ring)]"
            />
          </div>
          <button
            type="submit"
            disabled={resetBusy || !resetEmail.trim()}
            className="rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors hover:bg-secondary disabled:opacity-40"
          >
            {resetBusy ? "Issuing…" : "Issue reset link"}
          </button>
        </form>
        {resetLink && (
          <div>
            <label htmlFor="reset-link" className="text-xs font-medium">
              One-time password reset link
            </label>
            <input
              id="reset-link"
              readOnly
              value={resetLink}
              onFocus={(e) => e.currentTarget.select()}
              className="mt-1 w-full rounded-lg border bg-background px-3 py-2 font-mono text-xs outline-none focus:ring-2 focus:ring-[color:var(--ring)]"
            />
            <p className="mt-1 text-[11px] text-muted-foreground">
              Send this link through a trusted channel. It is not stored and cannot be shown again.
            </p>
          </div>
        )}
      </section>

      <section aria-label="Invitations">
        {invitations && invitations.length === 0 ? (
          <EmptyState title="No invitations yet">
            Press <strong>Create invitation</strong> above to generate a one-time link for a colleague. Invited staff
            open that link to choose a password and sign in.
          </EmptyState>
        ) : (
          <ul className="space-y-3">
            {(invitations ?? []).map((inv) => (
              <li key={inv.id} className="vy-hairline-card p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-mono text-sm">{inv.email}</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      role {inv.role} · {inv.status} · expires {inv.expiresAt.slice(0, 10)}
                    </p>
                  </div>
                  {inv.status === "pending" && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        void revoke(inv.id);
                      }}
                      className="rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors hover:bg-secondary disabled:opacity-40"
                    >
                      Revoke
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-label="Staff members" className="vy-hairline-card p-5">
        <h2 className="vy-serif text-lg">Staff members</h2>
        <p className="mt-1 max-w-3xl text-xs text-muted-foreground">
          Change a colleague&apos;s role or deactivate an account. Role changes and deactivation revoke existing
          sessions; your own account and the organisation&apos;s last active owner are protected, and only an owner may
          manage an owner account.
        </p>
        {!canManageStaff && (
          <p className="mt-2 text-xs text-muted-foreground">
            Sign in as an administrator to change roles or deactivate accounts.
          </p>
        )}
        {staffMembers && staffMembers.length === 0 ? (
          <p className="mt-3 text-xs text-muted-foreground">
            No staff accounts in this organisation yet. Create an invitation to add one.
          </p>
        ) : (
          <ul className="mt-4 space-y-3">
            {(staffMembers ?? []).map((member) => (
              <li key={member.id} className="border-b pb-3 last:border-0 last:pb-0">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div className="min-w-0">
                    <p className="break-all font-mono text-sm">
                      {member.email}
                      {member.isSelf ? " (you)" : ""}
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {member.disabledAt ? `deactivated ${member.disabledAt.slice(0, 10)}` : "active"}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label={`Branch for ${member.email}`}
                      value={member.branchId ?? ""}
                      disabled={!canManageStaff || staffBusy || (branches ?? []).length === 0}
                      onChange={(e) => {
                        void changeStaffBranch(member.id, e.target.value);
                      }}
                      className="rounded-full border bg-background px-3 py-1.5 text-xs outline-none focus:ring-2 focus:ring-[color:var(--ring)] disabled:opacity-40"
                    >
                      <option value="">No branch</option>
                      {(branches ?? []).map((branch) => (
                        <option key={branch.id} value={branch.id}>
                          {branch.name}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label={`Role for ${member.email}`}
                      value={member.role}
                      disabled={!canManageStaff || staffBusy || member.isSelf || member.disabledAt !== null}
                      onChange={(e) => {
                        void changeStaffRole(member.id, e.target.value);
                      }}
                      className="rounded-full border bg-background px-3 py-1.5 text-xs outline-none focus:ring-2 focus:ring-[color:var(--ring)] disabled:opacity-40"
                    >
                      {ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      aria-label={`${member.disabledAt ? "Reactivate" : "Deactivate"} ${member.email}`}
                      disabled={!canManageStaff || staffBusy || member.isSelf}
                      onClick={() => {
                        void toggleStaffDisabled(member);
                      }}
                      className="rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors hover:bg-secondary disabled:opacity-40"
                    >
                      {member.disabledAt ? "Reactivate" : "Deactivate"}
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <ReviewerWorkloadPanel />

      <BillingOverviewPanel />

      <section aria-label="Audit activity" className="vy-hairline-card p-5">
        <h2 className="vy-serif text-lg">Audit activity</h2>
        <p className="mt-1 max-w-3xl text-xs text-muted-foreground">
          Recent organisation audit events (admin-only, last 20). Metadata values are not shown here to keep this
          overview compact; the admin JSON export at <code>/api/audit/export</code> carries the full record.
        </p>
        <div className="mt-2">
          <a
            href="/api/audit/export"
            className="inline-block rounded-full border px-4 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--ring)]"
          >
            Download audit export
          </a>
        </div>
        {auditEvents && auditEvents.length === 0 ? (
          <p className="mt-3 text-xs text-muted-foreground">No audit events yet.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {(auditEvents ?? []).map((ev) => (
              <li
                key={ev.id}
                className="flex flex-wrap items-center justify-between gap-2 border-b pb-2 text-xs last:border-0 last:pb-0"
              >
                <span className="break-all font-mono">{ev.action}</span>
                <span className="text-muted-foreground">
                  {ev.actorId ? `actor ${ev.actorId}` : "system / demo"} ·{" "}
                  {new Date(ev.createdAt).toLocaleString("en-IN", {
                    day: "numeric",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-label="AI failure log" className="vy-hairline-card p-5">
        <h2 className="vy-serif text-lg">AI failure log</h2>
        <p className="mt-1 max-w-3xl text-xs text-muted-foreground">
          Recent privacy-safe AI failure metadata (last 20). This view carries stage, provider/model, error name/code,
          breaker state and latency only — no prompts, answers or prescription text.
        </p>
        {aiFailures && aiFailures.length === 0 ? (
          <p className="mt-3 text-xs text-muted-foreground">No AI failure events recorded.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {(aiFailures ?? []).map((f) => (
              <li
                key={f.id}
                className="flex flex-wrap items-center justify-between gap-2 border-b pb-2 text-xs last:border-0 last:pb-0"
              >
                <span className="break-all font-mono">
                  {f.stage} · {f.errorName}
                  {f.errorCode ? ` (${f.errorCode})` : ""}
                </span>
                <span className="text-muted-foreground">
                  {f.provider}
                  {f.model ? `/${f.model}` : ""} · {f.latencyMs} ms
                  {f.breakerState ? ` · breaker ${f.breakerState}` : ""} ·{" "}
                  {new Date(f.createdAt).toLocaleString("en-IN", {
                    day: "numeric",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {flags === null ? null : (
        <section aria-label="Feature flags" className="vy-hairline-card p-5">
          <h2 className="vy-serif text-lg">Feature flags</h2>
          <p className="mt-1 max-w-3xl text-xs text-muted-foreground">
            Organisation-level switches for built capabilities. Planned flags describe what is not built — they cannot be
            enabled.
          </p>
          <ul className="mt-3 space-y-2 text-xs">
            {flags.map((f) => (
              <li
                key={f.key}
                className="flex flex-wrap items-start justify-between gap-3 border-b pb-2 last:border-0 last:pb-0"
              >
                <span className="min-w-0 flex-1">
                  <span className="font-mono font-medium">{f.key}</span>{" "}
                  <span className="text-muted-foreground">
                    · {f.enabled ? "Enabled" : "Disabled"}
                    {f.overridden ? " (organisation override)" : " (default)"} · {f.state}
                  </span>
                  <span className="mt-0.5 block text-muted-foreground">{f.description}</span>
                </span>
                <button
                  type="button"
                  disabled={f.state !== "available" || flagBusy === f.key}
                  onClick={() => void toggleFlag(f.key, !f.enabled)}
                  aria-label={`${f.enabled ? "Disable" : "Enable"} ${f.key}`}
                  className="rounded-full border px-4 py-1.5 font-semibold transition-colors hover:bg-secondary disabled:opacity-40"
                >
                  {f.enabled ? "Disable" : "Enable"}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
