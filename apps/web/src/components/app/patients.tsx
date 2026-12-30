"use client";

/**
 * Patients panel — organisation patient registry (Phase Five C, first slice).
 *
 * Lists the organisation's patients, lets clinical roles switch the active
 * patient (an HttpOnly cookie re-verified against the organisation by scopeFor),
 * create a new operational patient record, and correct an existing profile in
 * place through the organisation-scoped `PATCH /api/patients` (P5-13).
 * Consent records and per-patient staff assignment are not yet implemented.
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
          changed field names only. Consent records and per-patient staff assignment are not yet implemented.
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
    </div>
  );
}
