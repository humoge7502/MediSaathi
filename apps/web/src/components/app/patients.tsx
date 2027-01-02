"use client";

/**
 * Patients panel — organisation patient registry (Phase Five C, first slice).
 *
 * Lists the organisation's patients, lets clinical roles switch the active
 * patient (an HttpOnly cookie re-verified against the organisation by scopeFor),
 * create a new operational patient record, and correct an existing profile in
 * place through the organisation-scoped `PATCH /api/patients` (P5-13).
 * Consent records for the active patient (append-only register, P5-16) are read
 * and recorded here; they do not gate any workflow. Per-patient staff
 * assignment is not yet implemented.
 */
import { useEffect, useState } from "react";
import { api, patch, post, CONTEXT_LABELS } from "@/lib/client";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton, SkeletonCard, SkeletonHeading, SkeletonRows } from "@/components/ui/skeleton";
import { AlertLine, StatusLine } from "@/components/ui/status-line";

interface Patient {
  id: string;
  name: string;
  ageYears: number | null;
  sex: string | null;
  contexts: string[];
  active: boolean;
  createdAt: string;
}

interface PatientsData {
  patients: Patient[];
  activePatientId: string | null;
}

/** P5-16 consent register for the active patient (API shape of GET /api/consents). */
interface ConsentSummaryRow {
  type: string;
  current: "granted" | "withdrawn" | null;
  since: string | null;
  policyVersion: string | null;
  records: number;
}

interface ConsentListResult {
  patientId: string;
  summary: ConsentSummaryRow[];
  enforced: boolean;
}

interface CareTeamMember {
  userId: string;
  role: string | null;
  assignedAt: string;
  assignedById: string | null;
  assignedByRole: string | null;
}

interface CareTeamResult {
  patientId: string;
  members: CareTeamMember[];
  count: number;
}

interface ReviewerOption {
  id: string;
  email: string;
  role: string;
}

interface FollowUpRow {
  id: string;
  reason: string;
  dueAt: string | null;
  status: "open" | "done" | "cancelled";
  createdAt: string;
  completedAt: string | null;
  outcomeNote: string;
}

interface FollowUpListResult {
  patientId: string;
  followUps: FollowUpRow[];
  counts: { open: number; done: number; cancelled: number };
}

interface ReportedMedicationRow {
  id: string;
  name: string;
  doseText: string;
  frequencyText: string;
  source: string;
  recordedById: string | null;
  recordedByRole: string | null;
  createdAt: string;
  matchedMedicationId: string | null;
}

interface HistoryDoseCounts {
  total: number;
  taken: number;
  skipped: number;
  missed: number;
  pending: number;
}

interface HistoryMedication {
  medicationId: string;
  brand: string;
  molecule: string;
  doseMg: number;
  frequencyCode: string;
  doseCounts: HistoryDoseCounts;
}

interface HistoryPlan {
  planId: string;
  status: string;
  label: string;
  createdAt: string;
  medications: HistoryMedication[];
}

interface MedicationHistoryResult {
  patientId: string;
  plans: HistoryPlan[];
  totals: { plans: number; medications: number; doses: number };
}

interface ReconciliationSummary {
  patientId: string;
  reported: ReportedMedicationRow[];
  onPlanNotReported: { medicationId: string; brand: string; molecule: string }[];
  counts: {
    reported: number;
    matched: number;
    unmatchedReported: number;
    onPlanNotReported: number;
    activePlanMedications: number;
  };
}

const CONSENT_TYPES = ["care_management", "caregiver_sharing", "follow_up_contact"] as const;

function consentTypeLabel(type: string): string {
  return type.replace(/_/g, " ");
}

async function fetchPatients(): Promise<PatientsData> {
  return await api<PatientsData>("/api/patients");
}

function contextLabel(code: string): string {
  return CONTEXT_LABELS.find((c) => c.code === code)?.label ?? code;
}

export function PatientsPanel() {
  const [data, setData] = useState<PatientsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");
  const [age, setAge] = useState("");
  const [sex, setSex] = useState("");
  const [contexts, setContexts] = useState<string[]>([]);
  // P5-13 edit state: one patient row at a time is being corrected in place.
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editAge, setEditAge] = useState("");
  const [editSex, setEditSex] = useState("");
  const [editContexts, setEditContexts] = useState<string[]>([]);
  // P5-16 consent register for the active patient.
  const [consents, setConsents] = useState<ConsentListResult | null>(null);
  const [consentsFailed, setConsentsFailed] = useState(false);
  const [consentType, setConsentType] = useState<string>(CONSENT_TYPES[0]);
  const [consentStatus, setConsentStatus] = useState<"granted" | "withdrawn">("granted");
  const [consentPolicy, setConsentPolicy] = useState("");
  const [consentNote, setConsentNote] = useState("");
  // P5-19 per-patient care team for the active patient.
  const [careTeam, setCareTeam] = useState<CareTeamResult | null>(null);
  const [careTeamFailed, setCareTeamFailed] = useState(false);
  const [reviewers, setReviewers] = useState<ReviewerOption[]>([]);
  const [careMemberId, setCareMemberId] = useState("");
  // P5-20 follow-up tasks for the active patient.
  const [followUps, setFollowUps] = useState<FollowUpListResult | null>(null);
  const [followUpsFailed, setFollowUpsFailed] = useState(false);
  const [followReason, setFollowReason] = useState("");
  const [followDue, setFollowDue] = useState("");
  // P5-32 medication reconciliation card for the active patient.
  const [reconcil, setReconcil] = useState<ReconciliationSummary | null>(null);
  const [reconcilFailed, setReconcilFailed] = useState(false);
  const [reportedName, setReportedName] = useState("");
  const [reportedDose, setReportedDose] = useState("");
  // P5-33 medication history card for the active patient.
  const [medHistory, setMedHistory] = useState<MedicationHistoryResult | null>(null);
  const [medHistoryFailed, setMedHistoryFailed] = useState(false);

  const activePatientId = data?.activePatientId ?? null;

  useEffect(() => {
    let cancelled = false;
    api<{ reviewers: ReviewerOption[] }>("/api/queue/reviewers")
      .then((r) => {
        if (!cancelled) setReviewers(r.reviewers);
      })
      .catch(() => {
        // The picker simply stays empty; recording consent is unaffected.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (!activePatientId) return;
    api<CareTeamResult>(`/api/patients/care-team?patientId=${encodeURIComponent(activePatientId)}`)
      .then((r) => {
        if (!cancelled) {
          setCareTeam(r);
          setCareTeamFailed(false);
        }
      })
      .catch(() => {
        if (!cancelled) setCareTeamFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [activePatientId]);

  useEffect(() => {
    let cancelled = false;
    if (!activePatientId) return;
    api<FollowUpListResult>(`/api/follow-ups?patientId=${encodeURIComponent(activePatientId)}`)
      .then((r) => {
        if (!cancelled) {
          setFollowUps(r);
          setFollowUpsFailed(false);
        }
      })
      .catch(() => {
        if (!cancelled) setFollowUpsFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [activePatientId]);

  useEffect(() => {
    let cancelled = false;
    if (!activePatientId) return;
    api<MedicationHistoryResult>(`/api/patients/history?patientId=${encodeURIComponent(activePatientId)}`)
      .then((r) => {
        if (!cancelled) {
          setMedHistory(r);
          setMedHistoryFailed(false);
        }
      })
      .catch(() => {
        if (!cancelled) setMedHistoryFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [activePatientId]);

  useEffect(() => {
    let cancelled = false;
    if (!activePatientId) return;
    api<ReconciliationSummary>(`/api/reconciliation?patientId=${encodeURIComponent(activePatientId)}`)
      .then((r) => {
        if (!cancelled) {
          setReconcil(r);
          setReconcilFailed(false);
        }
      })
      .catch(() => {
        if (!cancelled) setReconcilFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [activePatientId]);

  useEffect(() => {
    let cancelled = false;
    if (!activePatientId) return;
    api<ConsentListResult>(`/api/consents?patientId=${encodeURIComponent(activePatientId)}`)
      .then((r) => {
        if (!cancelled) {
          setConsents(r);
          setConsentsFailed(false);
        }
      })
      .catch(() => {
        if (!cancelled) setConsentsFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [activePatientId]);

  useEffect(() => {
    let cancelled = false;
    fetchPatients()
      .then((d) => {
        if (!cancelled) setData(d);
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "Could not load patients");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  function toggleContext(code: string) {
    setContexts((prev) => (prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]));
  }

  function toggleEditContext(code: string) {
    setEditContexts((prev) => (prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]));
  }

  function startEdit(p: Patient) {
    setEditingId(p.id);
    setEditName(p.name);
    setEditAge(p.ageYears !== null ? String(p.ageYears) : "");
    setEditSex(p.sex ?? "");
    setEditContexts(p.contexts);
    setNotice(null);
    setError(null);
  }

  function cancelEdit() {
    setEditingId(null);
    setEditName("");
    setEditAge("");
    setEditSex("");
    setEditContexts([]);
  }

  async function saveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingId) return;
    setBusy(true);
    setNotice(null);
    setError(null);
    try {
      const body: Record<string, unknown> = {
        patientId: editingId,
        name: editName.trim(),
        ageYears: editAge.trim() === "" ? null : Number(editAge),
        sex: editSex,
        contexts: editContexts,
      };
      const r = await patch<{ patient: Patient }>("/api/patients", body);
      setNotice(`Patient ${r.patient.name} updated.`);
      cancelEdit();
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update the patient");
    } finally {
      setBusy(false);
    }
  }

  async function reload() {
    setData(await fetchPatients());
  }

  async function selectPatient(patientId: string, patientName: string) {
    setBusy(true);
    setNotice(null);
    setError(null);
    try {
      await post("/api/patients/select", { patientId });
      setNotice(`Switched to ${patientName}. New visits and plans use this patient.`);
      await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not select the patient");
    } finally {
      setBusy(false);
    }
  }

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    setError(null);
    try {
      const body: Record<string, unknown> = { name: name.trim(), contexts };
      if (age.trim() !== "") body.ageYears = Number(age);
      if (sex) body.sex = sex;
      const r = await post<{ patient: Patient }>("/api/patients", body);
      await post("/api/patients/select", { patientId: r.patient.id });
      setNotice(`Patient ${r.patient.name} created and selected.`);
      setName("");
      setAge("");
      setSex("");
      setContexts([]);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create the patient");
    } finally {
      setBusy(false);
    }
  }

  async function updateCareTeam(userId: string, assigned: boolean) {
    if (!activePatientId) return;
    setBusy(true);
    setNotice(null);
    setError(null);
    try {
      const r = await post<{ assigned: boolean; changed: boolean; userId: string }>(
        "/api/patients/care-team",
        { patientId: activePatientId, userId, assigned },
      );
      setNotice(
        r.changed
          ? assigned
            ? "Care-team member assigned."
            : "Care-team member removed."
          : "Care team unchanged.",
      );
      if (assigned) setCareMemberId("");
      const fresh = await api<CareTeamResult>(
        `/api/patients/care-team?patientId=${encodeURIComponent(activePatientId)}`,
      );
      setCareTeam(fresh);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update the care team");
    } finally {
      setBusy(false);
    }
  }

  async function refreshFollowUps(patientId: string) {
    setFollowUps(await api<FollowUpListResult>(`/api/follow-ups?patientId=${encodeURIComponent(patientId)}`));
  }

  async function createFollowUp(e: React.FormEvent) {
    e.preventDefault();
    if (!activePatientId) return;
    setBusy(true);
    setNotice(null);
    setError(null);
    try {
      const body: Record<string, unknown> = {
        patientId: activePatientId,
        reason: followReason.trim(),
      };
      if (followDue) body.dueAt = followDue;
      await post("/api/follow-ups", body);
      setNotice("Follow-up added.");
      setFollowReason("");
      setFollowDue("");
      await refreshFollowUps(activePatientId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add the follow-up");
    } finally {
      setBusy(false);
    }
  }

  async function resolveFollowUp(followUpId: string, status: "done" | "cancelled") {
    if (!activePatientId) return;
    setBusy(true);
    setNotice(null);
    setError(null);
    try {
      await post("/api/follow-ups/resolve", { followUpId, status });
      setNotice(status === "done" ? "Follow-up marked done." : "Follow-up cancelled.");
      await refreshFollowUps(activePatientId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not resolve the follow-up");
    } finally {
      setBusy(false);
    }
  }

  async function refreshReconciliation(patientId: string) {
    setReconcil(await api<ReconciliationSummary>(`/api/reconciliation?patientId=${encodeURIComponent(patientId)}`));
  }

  async function addReportedMedicine(e: React.FormEvent) {
    e.preventDefault();
    if (!activePatientId) return;
    setBusy(true);
    setNotice(null);
    setError(null);
    try {
      const body: Record<string, unknown> = { patientId: activePatientId, name: reportedName.trim() };
      if (reportedDose.trim()) body.doseText = reportedDose.trim();
      await post("/api/reconciliation", body);
      setNotice("Reported medicine added.");
      setReportedName("");
      setReportedDose("");
      await refreshReconciliation(activePatientId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add the reported medicine");
    } finally {
      setBusy(false);
    }
  }

  async function removeReportedMedicine(id: string) {
    if (!activePatientId) return;
    setBusy(true);
    setNotice(null);
    setError(null);
    try {
      await post("/api/reconciliation/remove", { id });
      setNotice("Reported medicine removed.");
      await refreshReconciliation(activePatientId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove the reported medicine");
    } finally {
      setBusy(false);
    }
  }

  async function recordConsent(e: React.FormEvent) {
    e.preventDefault();
    if (!activePatientId) return;
    setBusy(true);
    setNotice(null);
    setError(null);
    try {
      const body: Record<string, unknown> = {
        patientId: activePatientId,
        type: consentType,
        status: consentStatus,
        policyVersion: consentPolicy.trim(),
      };
      if (consentNote.trim()) body.note = consentNote.trim();
      const r = await post<{ consent: { type: string; status: string } }>("/api/consents", body);
      setNotice(`Consent recorded: ${consentTypeLabel(r.consent.type)} — ${r.consent.status}.`);
      setConsentNote("");
      const fresh = await api<ConsentListResult>(
        `/api/consents?patientId=${encodeURIComponent(activePatientId)}`,
      );
      setConsents(fresh);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not record the consent");
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <SkeletonCard>
          <SkeletonHeading />
          <Skeleton className="mt-3 h-3 w-4/5" />
        </SkeletonCard>
        <SkeletonCard>
          <SkeletonHeading />
          <SkeletonRows count={3} />
        </SkeletonCard>
      </div>
    );
  }

  const patients = data?.patients ?? [];
  // Consents belong to whichever patient they were fetched for: a stale result
  // from the previous active patient is treated as "not loaded yet".
  const currentConsents = consents && consents.patientId === activePatientId ? consents : null;
  const currentCareTeam = careTeam && careTeam.patientId === activePatientId ? careTeam : null;
  const currentFollowUps =
    followUps && followUps.patientId === activePatientId ? followUps : null;
  const currentReconciliation =
    reconcil && reconcil.patientId === activePatientId ? reconcil : null;
  const currentMedHistory =
    medHistory && medHistory.patientId === activePatientId ? medHistory : null;

  return (
    <div className="space-y-6">
      <div className="vy-hairline-card p-5">
        <p className="vy-eyebrow">Organisation</p>
        <h2 className="vy-serif text-lg">Patient registry</h2>
        <p className="mt-1 max-w-3xl text-xs text-muted-foreground">
          Choose the patient this workspace is acting for. Listing and switching are limited to owner, admin, clinician
          and reviewer accounts, and the selected patient is re-verified against your organisation on every request.
          The verify screen still asks for visit contexts explicitly; profile contexts here are stored for the patient
          record and family view. Each patient row can be corrected with <strong>Edit</strong>; the audit records the
          changed field names only. Consent decisions, the care team and follow-up tasks for the active patient are
          below.
        </p>
        <div className="mt-3 flex flex-col">
          <StatusLine text={notice} />
          <AlertLine text={error} />
        </div>
      </div>

      <section aria-label="Patients" className="vy-hairline-card p-5">
        <h3 className="vy-serif text-lg">Patients</h3>
        {patients.length === 0 ? (
          <EmptyState title="No patients yet">
            Press <strong>Add patient</strong> below to create the first patient record. A fresh demo install also
            mints its demo patient on first verification.
          </EmptyState>
        ) : (
          <ul className="mt-3 space-y-2">
            {patients.map((p) => (
              <li
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-2 border-b pb-2 text-xs last:border-0 last:pb-0"
              >
                <div className="min-w-0">
                  <p className="break-words text-sm font-medium">
                    {p.name}
                    {p.active && (
                      <span className="ml-2 rounded-full border px-2 py-0.5 text-[10px] text-muted-foreground">
                        Active
                      </span>
                    )}
                  </p>
                  <p className="mt-0.5 break-words text-[11px] text-muted-foreground">
                    {[p.ageYears !== null ? `${p.ageYears} yrs` : null, p.sex].filter(Boolean).join(" · ") ||
                      "No profile details"}
                    {p.contexts.length > 0
                      ? ` · ${p.contexts.map(contextLabel).join(", ")}`
                      : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => startEdit(p)}
                    aria-label={`Edit ${p.name}`}
                    className="rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors hover:bg-secondary disabled:opacity-40"
                  >
                    Edit
                  </button>
                  {!p.active && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void selectPatient(p.id, p.name)}
                      aria-label={`Switch to ${p.name}`}
                      className="rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors hover:bg-secondary disabled:opacity-40"
                    >
                      Switch
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {editingId !== null && (
        <form onSubmit={saveEdit} aria-label="Edit patient" className="vy-hairline-card space-y-4 p-5">
          <h3 className="vy-serif text-lg">Edit patient</h3>
          <p className="text-xs text-muted-foreground">
            Corrects the organisation-scoped patient record in place. The audit records the changed field names only.
          </p>
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-[14rem] flex-1">
              <label htmlFor="patient-edit-name" className="text-xs font-medium">
                Edit patient name
              </label>
              <input
                id="patient-edit-name"
                required
                maxLength={120}
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="mt-1 w-full rounded-full border bg-background px-3 py-1.5 text-xs outline-none focus:ring-2 focus:ring-[color:var(--ring)]"
              />
            </div>
            <div>
              <label htmlFor="patient-edit-age" className="text-xs font-medium">
                Edit age (years)
              </label>
              <input
                id="patient-edit-age"
                type="number"
                min={0}
                max={120}
                value={editAge}
                onChange={(e) => setEditAge(e.target.value)}
                className="mt-1 w-28 rounded-full border bg-background px-3 py-1.5 text-xs outline-none focus:ring-2 focus:ring-[color:var(--ring)]"
              />
            </div>
            <div>
              <label htmlFor="patient-edit-sex" className="text-xs font-medium">
                Edit sex
              </label>
              <select
                id="patient-edit-sex"
                value={editSex}
                onChange={(e) => setEditSex(e.target.value)}
                className="mt-1 rounded-full border bg-background px-3 py-1.5 text-xs outline-none focus:ring-2 focus:ring-[color:var(--ring)]"
              >
                <option value="">Not specified</option>
                <option value="female">Female</option>
                <option value="male">Male</option>
                <option value="other">Other</option>
              </select>
            </div>
          </div>
          <fieldset>
            <legend className="text-xs font-medium">Edit declared contexts</legend>
            <div className="mt-2 flex flex-wrap gap-3">
              {CONTEXT_LABELS.map((c) => (
                <label key={c.code} className="flex items-center gap-1.5 text-xs">
                  <input
                    type="checkbox"
                    checked={editContexts.includes(c.code)}
                    onChange={() => toggleEditContext(c.code)}
                    className="h-4 w-4"
                  />
                  {c.label}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="submit"
              disabled={busy || !editName.trim()}
              className="rounded-full px-5 py-2 text-sm font-semibold text-white transition-transform hover:scale-[1.02] disabled:opacity-40"
              style={{ background: "var(--vy-pine)" }}
            >
              {busy ? "Saving…" : "Save changes"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={cancelEdit}
              className="rounded-full border px-4 py-2 text-xs font-semibold transition-colors hover:bg-secondary disabled:opacity-40"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <form onSubmit={create} className="vy-hairline-card space-y-4 p-5">
        <h3 className="vy-serif text-lg">Add patient</h3>
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[14rem] flex-1">
            <label htmlFor="patient-name" className="text-xs font-medium">
              Patient name
            </label>
            <input
              id="patient-name"
              required
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded-full border bg-background px-3 py-1.5 text-xs outline-none focus:ring-2 focus:ring-[color:var(--ring)]"
            />
          </div>
          <div>
            <label htmlFor="patient-age" className="text-xs font-medium">
              Age (years)
            </label>
            <input
              id="patient-age"
              type="number"
              min={0}
              max={120}
              value={age}
              onChange={(e) => setAge(e.target.value)}
              className="mt-1 w-28 rounded-full border bg-background px-3 py-1.5 text-xs outline-none focus:ring-2 focus:ring-[color:var(--ring)]"
            />
          </div>
          <div>
            <label htmlFor="patient-sex" className="text-xs font-medium">
              Sex
            </label>
            <select
              id="patient-sex"
              value={sex}
              onChange={(e) => setSex(e.target.value)}
              className="mt-1 rounded-full border bg-background px-3 py-1.5 text-xs outline-none focus:ring-2 focus:ring-[color:var(--ring)]"
            >
              <option value="">Not specified</option>
              <option value="female">Female</option>
              <option value="male">Male</option>
              <option value="other">Other</option>
            </select>
          </div>
        </div>
        <fieldset>
          <legend className="text-xs font-medium">Declared contexts</legend>
          <div className="mt-2 flex flex-wrap gap-3">
            {CONTEXT_LABELS.map((c) => (
              <label key={c.code} className="flex items-center gap-1.5 text-xs">
                <input
                  type="checkbox"
                  checked={contexts.includes(c.code)}
                  onChange={() => toggleContext(c.code)}
                  className="h-4 w-4"
                />
                {c.label}
              </label>
            ))}
          </div>
        </fieldset>
        <button
          type="submit"
          disabled={busy || !name.trim()}
          className="rounded-full px-5 py-2 text-sm font-semibold text-white transition-transform hover:scale-[1.02] disabled:opacity-40"
          style={{ background: "var(--vy-pine)" }}
        >
          {busy ? "Saving…" : "Add patient"}
        </button>
      </form>

      <section aria-label="Care team" className="vy-hairline-card p-5">
        <h3 className="vy-serif text-lg">Care team</h3>
        <p className="mt-1 max-w-3xl text-xs text-muted-foreground">
          Clinical reviewers responsible for the active patient's care inside your organisation. A coordination label
          only — no access is derived from it.
        </p>
        {!activePatientId ? (
          <p className="mt-3 text-xs text-muted-foreground">
            Select or add a patient to see and assign the care team.
          </p>
        ) : careTeamFailed ? (
          <p className="mt-3 text-xs text-muted-foreground">Care team is unavailable right now.</p>
        ) : currentCareTeam === null ? (
          <div className="mt-3 space-y-2" aria-busy="true">
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-4/5" />
          </div>
        ) : (
          <>
            {currentCareTeam.members.length === 0 ? (
              <p className="mt-3 text-xs text-muted-foreground">No care-team members assigned yet.</p>
            ) : (
              <ul className="mt-3 space-y-1 text-xs">
                {currentCareTeam.members.map((m) => {
                  const match = reviewers.find((r) => r.id === m.userId);
                  return (
                    <li
                      key={m.userId}
                      className="flex flex-wrap items-center justify-between gap-2 border-b pb-1 last:border-0 last:pb-0"
                    >
                      <span>
                        <span className="font-medium">{match ? match.email : `member ${m.userId.slice(0, 8)}…`}</span>{" "}
                        <span className="text-muted-foreground">({m.role ?? "unknown role"})</span>
                      </span>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void updateCareTeam(m.userId, false)}
                        aria-label={`Remove ${match ? match.email : m.userId.slice(0, 8)} from care team`}
                        className="rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors hover:bg-secondary disabled:opacity-40"
                      >
                        Remove
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            <div className="mt-4 flex flex-wrap items-end gap-3">
              <div className="min-w-[16rem] flex-1">
                <label htmlFor="care-team-member" className="text-xs font-medium">
                  Add care-team member
                </label>
                <select
                  id="care-team-member"
                  value={careMemberId}
                  onChange={(e) => setCareMemberId(e.target.value)}
                  className="mt-1 w-full rounded-full border bg-background px-3 py-1.5 text-xs outline-none focus:ring-2 focus:ring-[color:var(--ring)]"
                >
                  <option value="">Choose a clinical reviewer…</option>
                  {reviewers
                    .filter((r) => !currentCareTeam.members.some((m) => m.userId === r.id))
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.email} ({r.role})
                      </option>
                    ))}
                </select>
              </div>
              <button
                type="button"
                disabled={busy || !careMemberId}
                onClick={() => void updateCareTeam(careMemberId, true)}
                className="rounded-full px-5 py-2 text-sm font-semibold text-white transition-transform hover:scale-[1.02] disabled:opacity-40"
                style={{ background: "var(--vy-pine)" }}
              >
                Assign to care team
              </button>
            </div>
          </>
        )}
      </section>

      <section aria-label="Consent records" className="vy-hairline-card p-5">
        <h3 className="vy-serif text-lg">Consent records</h3>
        <p className="mt-1 max-w-3xl text-xs text-muted-foreground">
          Append-only register of the consent decisions a clinician records for the active patient. It does not
          establish a lawful basis and no workflow consults these rows; the consent policy is a human decision.
        </p>
        {!activePatientId ? (
          <p className="mt-3 text-xs text-muted-foreground">
            Select or add a patient to see and record consent decisions.
          </p>
        ) : consentsFailed ? (
          <p className="mt-3 text-xs text-muted-foreground">Consent records are unavailable right now.</p>
        ) : currentConsents === null ? (
          <div className="mt-3 space-y-2" aria-busy="true">
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-4/5" />
          </div>
        ) : (
          <>
            <ul className="mt-3 space-y-1 text-xs">
              {currentConsents.summary.map((row) => (
                <li
                  key={row.type}
                  className="flex flex-wrap items-center justify-between gap-2 border-b pb-1 last:border-0 last:pb-0"
                >
                  <span className="font-medium capitalize">{consentTypeLabel(row.type)}</span>
                  <span className="text-muted-foreground">
                    {row.current === null
                      ? "Not recorded"
                      : `${row.current === "granted" ? "Granted" : "Withdrawn"}${
                          row.policyVersion ? ` · ${row.policyVersion}` : ""
                        }${row.records > 1 ? ` · ${row.records} decisions` : ""}`}
                  </span>
                </li>
              ))}
            </ul>
            <form onSubmit={recordConsent} aria-label="Record consent decision" className="mt-4 space-y-3">
              <div className="flex flex-wrap items-end gap-3">
                <div>
                  <label htmlFor="consent-type" className="text-xs font-medium">
                    Consent type
                  </label>
                  <select
                    id="consent-type"
                    value={consentType}
                    onChange={(e) => setConsentType(e.target.value)}
                    className="mt-1 rounded-full border bg-background px-3 py-1.5 text-xs outline-none focus:ring-2 focus:ring-[color:var(--ring)]"
                  >
                    {CONSENT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {consentTypeLabel(t)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="consent-status" className="text-xs font-medium">
                    Decision
                  </label>
                  <select
                    id="consent-status"
                    value={consentStatus}
                    onChange={(e) => setConsentStatus(e.target.value as "granted" | "withdrawn")}
                    className="mt-1 rounded-full border bg-background px-3 py-1.5 text-xs outline-none focus:ring-2 focus:ring-[color:var(--ring)]"
                  >
                    <option value="granted">Granted</option>
                    <option value="withdrawn">Withdrawn</option>
                  </select>
                </div>
                <div className="min-w-[12rem] flex-1">
                  <label htmlFor="consent-policy" className="text-xs font-medium">
                    Policy version
                  </label>
                  <input
                    id="consent-policy"
                    required
                    maxLength={60}
                    value={consentPolicy}
                    onChange={(e) => setConsentPolicy(e.target.value)}
                    placeholder="e.g. clinic-consent-v1"
                    className="mt-1 w-full rounded-full border bg-background px-3 py-1.5 text-xs outline-none focus:ring-2 focus:ring-[color:var(--ring)]"
                  />
                </div>
                <div className="min-w-[14rem] flex-1">
                  <label htmlFor="consent-note" className="text-xs font-medium">
                    Note (optional)
                  </label>
                  <input
                    id="consent-note"
                    maxLength={280}
                    value={consentNote}
                    onChange={(e) => setConsentNote(e.target.value)}
                    className="mt-1 w-full rounded-full border bg-background px-3 py-1.5 text-xs outline-none focus:ring-2 focus:ring-[color:var(--ring)]"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={busy || !consentPolicy.trim()}
                className="rounded-full px-5 py-2 text-sm font-semibold text-white transition-transform hover:scale-[1.02] disabled:opacity-40"
                style={{ background: "var(--vy-pine)" }}
              >
                {busy ? "Saving…" : "Record consent"}
              </button>
            </form>
          </>
        )}
      </section>

      <section aria-label="Follow-ups" className="vy-hairline-card p-5">
        <h3 className="vy-serif text-lg">Follow-ups</h3>
        <p className="mt-1 max-w-3xl text-xs text-muted-foreground">
          Follow-up tasks for the active patient. A coordination record only — no reminder is sent and no workflow
          is gated on them.
        </p>
        {!activePatientId ? (
          <p className="mt-3 text-xs text-muted-foreground">
            Select or add a patient to see and add follow-ups.
          </p>
        ) : followUpsFailed ? (
          <p className="mt-3 text-xs text-muted-foreground">Follow-ups are unavailable right now.</p>
        ) : currentFollowUps === null ? (
          <div className="mt-3 space-y-2" aria-busy="true">
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-4/5" />
          </div>
        ) : (
          <>
            <p className="mt-2 text-xs text-muted-foreground">
              {currentFollowUps.counts.open} open · {currentFollowUps.counts.done} done ·{" "}
              {currentFollowUps.counts.cancelled} cancelled
            </p>
            {currentFollowUps.followUps.length === 0 ? (
              <p className="mt-2 text-xs text-muted-foreground">No follow-ups yet.</p>
            ) : (
              <ul className="mt-2 space-y-1 text-xs">
                {currentFollowUps.followUps.map((f) => (
                  <li
                    key={f.id}
                    className="flex flex-wrap items-center justify-between gap-2 border-b pb-1 last:border-0 last:pb-0"
                  >
                    <span className="min-w-0">
                      <span className="break-words font-medium">{f.reason}</span>{" "}
                      <span className="text-muted-foreground">
                        · {f.status}
                        {f.dueAt ? ` · due ${f.dueAt.slice(0, 10)}` : ""}
                      </span>
                    </span>
                    {f.status === "open" && (
                      <span className="flex gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void resolveFollowUp(f.id, "done")}
                          aria-label={`Mark done: ${f.reason}`}
                          className="rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors hover:bg-secondary disabled:opacity-40"
                        >
                          Done
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void resolveFollowUp(f.id, "cancelled")}
                          aria-label={`Cancel: ${f.reason}`}
                          className="rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors hover:bg-secondary disabled:opacity-40"
                        >
                          Cancel
                        </button>
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <form onSubmit={createFollowUp} aria-label="Add follow-up" className="mt-4 space-y-3">
              <div className="flex flex-wrap items-end gap-3">
                <div className="min-w-[16rem] flex-1">
                  <label htmlFor="followup-reason" className="text-xs font-medium">
                    Follow-up reason
                  </label>
                  <input
                    id="followup-reason"
                    required
                    maxLength={200}
                    value={followReason}
                    onChange={(e) => setFollowReason(e.target.value)}
                    className="mt-1 w-full rounded-full border bg-background px-3 py-1.5 text-xs outline-none focus:ring-2 focus:ring-[color:var(--ring)]"
                  />
                </div>
                <div>
                  <label htmlFor="followup-due" className="text-xs font-medium">
                    Due date (optional)
                  </label>
                  <input
                    id="followup-due"
                    type="date"
                    value={followDue}
                    onChange={(e) => setFollowDue(e.target.value)}
                    className="mt-1 rounded-full border bg-background px-3 py-1.5 text-xs outline-none focus:ring-2 focus:ring-[color:var(--ring)]"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={busy || !followReason.trim()}
                className="rounded-full px-5 py-2 text-sm font-semibold text-white transition-transform hover:scale-[1.02] disabled:opacity-40"
                style={{ background: "var(--vy-pine)" }}
              >
                Add follow-up
              </button>
            </form>
          </>
        )}
      </section>

      <section aria-label="Medication reconciliation" className="vy-hairline-card p-5">
        <h3 className="vy-serif text-lg">Medication reconciliation</h3>
        <p className="mt-1 max-w-3xl text-xs text-muted-foreground">
          What the patient reports taking, compared by name with the active plan. A text comparison only — no clinical
          judgement, nothing is changed.
        </p>
        {!activePatientId ? (
          <p className="mt-3 text-xs text-muted-foreground">
            Select or add a patient to see and record reported medicines.
          </p>
        ) : reconcilFailed ? (
          <p className="mt-3 text-xs text-muted-foreground">Medication reconciliation is unavailable right now.</p>
        ) : currentReconciliation === null ? (
          <div className="mt-3 space-y-2" aria-busy="true">
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-4/5" />
          </div>
        ) : (
          <>
            <p className="mt-2 text-xs text-muted-foreground">
              {currentReconciliation.counts.reported} reported · {currentReconciliation.counts.matched} matched ·{" "}
              {currentReconciliation.counts.unmatchedReported} unmatched · {currentReconciliation.counts.onPlanNotReported}{" "}
              on the plan, not reported
            </p>
            {currentReconciliation.reported.length === 0 ? (
              <p className="mt-2 text-xs text-muted-foreground">No reported medicines yet.</p>
            ) : (
              <ul className="mt-2 space-y-1 text-xs">
                {currentReconciliation.reported.map((r) => (
                  <li
                    key={r.id}
                    className="flex flex-wrap items-center justify-between gap-2 border-b pb-1 last:border-0 last:pb-0"
                  >
                    <span className="min-w-0">
                      <span className="break-words font-medium">{r.name}</span>{" "}
                      <span className="text-muted-foreground">
                        · {r.matchedMedicationId ? "matches the active plan" : "no match on the active plan"}
                        {r.doseText ? ` · ${r.doseText}` : ""}
                      </span>
                    </span>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void removeReportedMedicine(r.id)}
                      aria-label={`Remove: ${r.name}`}
                      className="rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors hover:bg-secondary disabled:opacity-40"
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <form onSubmit={addReportedMedicine} aria-label="Add reported medicine" className="mt-4 space-y-3">
              <div className="flex flex-wrap items-end gap-3">
                <div className="min-w-[16rem] flex-1">
                  <label htmlFor="reported-name" className="text-xs font-medium">
                    Reported medicine
                  </label>
                  <input
                    id="reported-name"
                    required
                    maxLength={120}
                    value={reportedName}
                    onChange={(e) => setReportedName(e.target.value)}
                    className="mt-1 w-full rounded-full border bg-background px-3 py-1.5 text-xs outline-none focus:ring-2 focus:ring-[color:var(--ring)]"
                  />
                </div>
                <div>
                  <label htmlFor="reported-dose" className="text-xs font-medium">
                    Dose (optional)
                  </label>
                  <input
                    id="reported-dose"
                    maxLength={60}
                    value={reportedDose}
                    onChange={(e) => setReportedDose(e.target.value)}
                    className="mt-1 rounded-full border bg-background px-3 py-1.5 text-xs outline-none focus:ring-2 focus:ring-[color:var(--ring)]"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={busy || !reportedName.trim()}
                className="rounded-full px-5 py-2 text-sm font-semibold text-white transition-transform hover:scale-[1.02] disabled:opacity-40"
                style={{ background: "var(--vy-pine)" }}
              >
                Add reported medicine
              </button>
            </form>
          </>
        )}
      </section>

      <section aria-label="Medication history" className="vy-hairline-card p-5">
        <h3 className="vy-serif text-lg">Medication history</h3>
        <p className="mt-1 max-w-3xl text-xs text-muted-foreground">
          The patient&apos;s therapy plans with their medicines and the dose counts recorded against them. Read-only.
        </p>
        {!activePatientId ? (
          <p className="mt-3 text-xs text-muted-foreground">Select or add a patient to see their medication history.</p>
        ) : medHistoryFailed ? (
          <p className="mt-3 text-xs text-muted-foreground">Medication history is unavailable right now.</p>
        ) : currentMedHistory === null ? (
          <div className="mt-3 space-y-2" aria-busy="true">
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-4/5" />
          </div>
        ) : (
          <>
            <p className="mt-2 text-xs text-muted-foreground">
              {currentMedHistory.totals.plans} plans · {currentMedHistory.totals.medications} medicines ·{" "}
              {currentMedHistory.totals.doses} doses
            </p>
            {currentMedHistory.plans.length === 0 ? (
              <p className="mt-2 text-xs text-muted-foreground">No therapy plans yet.</p>
            ) : (
              <div className="mt-2 space-y-3 text-xs">
                {currentMedHistory.plans.map((plan) => (
                  <div key={plan.planId}>
                    <p className="font-medium">
                      {plan.label || "Untitled plan"}{" "}
                      <span className="font-normal text-muted-foreground">
                        · {plan.status} · {plan.createdAt.slice(0, 10)}
                      </span>
                    </p>
                    <ul className="mt-1 space-y-1">
                      {plan.medications.map((med) => (
                        <li key={med.medicationId} className="text-muted-foreground">
                          <span className="font-medium text-foreground">{med.brand}</span> ({med.molecule}) ·{" "}
                          {med.doseMg} mg {med.frequencyCode} · {med.doseCounts.taken}/{med.doseCounts.total} doses taken
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
