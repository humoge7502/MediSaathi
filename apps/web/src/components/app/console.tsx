"use client";

/**
 * Review console (MED-012) — the human side of the gate law.
 *
 * The confidence gate routes uncertain fields to a persisted confirmation queue
 * that *deterministically blocks* therapy-plan generation. This panel is where a
 * human resolves them: it lists every open queue item across prescriptions, shows
 * the machine's read, its reading confidence and the fused score that routed it,
 * and offers three deliberate actions
 *
 *   confirm  -> the human read (or a corrected brand) becomes the field
 *   correct  -> a corrected brand must resolve against the formulary (422 otherwise)
 *   reject   -> the read is withdrawn; the plan stays blocked
 *
 * Every action is a single transition; a replay is refused, never applied. The
 * append-only transition log is shown underneath, because "who resolved what,
 * when, and why" is part of the safety record, not a debugging nicety.
 *
 * Nothing here diagnoses or advises. It is a review surface for readings.
 */

import { useCallback, useEffect, useState } from "react";
import { api, post } from "@/lib/client";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton, SkeletonCard, SkeletonHeading, SkeletonRows } from "@/components/ui/skeleton";
import { AlertLine, StatusLine } from "@/components/ui/status-line";

interface OpenItem {
  id: string;
  prescriptionId: string;
  fieldIndex: number;
  rawText: string;
  fused: number;
  band: string;
  why: string;
  state: string;
  assignedToId: string | null;
  escalatedAt: string | null;
  escalatedById: string | null;
  escalationReason: string;
  createdAt: string;
  prescription: { verdict: string; confidence: number; rawText: string; createdAt: string };
}

interface Reviewer {
  id: string;
  email: string;
  role: string;
}

interface ReviewerComment {
  id: string;
  fieldIndex: number;
  authorId: string | null;
  authorRole: string;
  body: string;
  createdAt: string;
}

interface CommentsResponse {
  comments: ReviewerComment[];
  count: number;
}

interface OpenResponse {
  open: OpenItem[];
  count: number;
}

interface QueueStatusResponse {
  prescriptionId: string;
  pending: number;
  confirmed: number;
  rejected: number;
  blocked: boolean;
  blockedReason: string | null;
  items: {
    fieldIndex: number;
    rawText: string;
    fused: number;
    band: string;
    why: string;
    state: string;
    resolvedBrand: string | null;
    actor: string;
    note: string;
  }[];
}

interface HistoryResponse {
  transitions: {
    transitionId?: string;
    fieldIndex: number;
    fromState: string;
    toState: string;
    actor: string;
    note: string;
    createdAt: string;
  }[];
  count: number;
}

interface ResolvedReviewRecord {
  id: string;
  prescriptionId: string;
  fieldIndex: number;
  rawText: string;
  resolvedBrand: string | null;
  state: "confirmed" | "rejected";
  resolvedAt: string;
  actor: string;
  actorId: string | null;
  actorRole: string | null;
  note: string;
}

interface ResolvedReviewsResponse {
  records: ResolvedReviewRecord[];
  count: number;
}

interface EscalatedReviewRecord {
  id: string;
  prescriptionId: string;
  fieldIndex: number;
  rawText: string;
  readingConfidence: number;
  why: string;
  escalatedAt: string;
  escalatedById: string | null;
  escalatedByRole: string | null;
  reason: string;
  routedToId: string | null;
  routedToRole: string | null;
}

interface EscalatedReviewsResponse {
  records: EscalatedReviewRecord[];
  count: number;
}

const STATE_STYLE: Record<string, string> = {
  pending: "vy-sev-moderate",
  confirmed: "vy-sev-pass",
  rejected: "vy-sev-severe",
};

export function ReviewConsole() {
  const [open, setOpen] = useState<OpenItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [status, setStatus] = useState<QueueStatusResponse | null>(null);
  const [history, setHistory] = useState<HistoryResponse | null>(null);
  const [brand, setBrand] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  // Phase Five D: reviewer assignment + append-only comments. `activeKey` is
  // `${prescriptionId}:${fieldIndex}` — the one item the comment box belongs to
  // (the same single-active-draft convention as `activeId` for brand/note).
  const [reviewers, setReviewers] = useState<Reviewer[]>([]);
  const [commentsByKey, setCommentsByKey] = useState<Record<string, ReviewerComment[]>>({});
  const [openComments, setOpenComments] = useState<Record<string, boolean>>({});
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [commentText, setCommentText] = useState("");
  const [escalationReason, setEscalationReason] = useState("");
  const [resolved, setResolved] = useState<ResolvedReviewRecord[] | null>(null);
  const [resolvedFailed, setResolvedFailed] = useState(false);
  const [escalated, setEscalated] = useState<EscalatedReviewRecord[] | null>(null);
  const [escalatedFailed, setEscalatedFailed] = useState(false);

  const keyOf = (item: { prescriptionId: string; fieldIndex: number }) =>
    `${item.prescriptionId}:${item.fieldIndex}`;

  const refreshOpen = useCallback(async () => {
    try {
      const r = await api<OpenResponse>("/api/queue");
      setOpen(r.open);
      setError(null);
      return r.open;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load the queue");
      return [];
    }
  }, []);

  const refreshResolved = useCallback(async () => {
    try {
      const r = await api<ResolvedReviewsResponse>("/api/queue/resolved");
      setResolved(r.records);
      setResolvedFailed(false);
    } catch {
      setResolvedFailed(true);
    }
  }, []);

  const refreshEscalated = useCallback(async () => {
    try {
      const r = await api<EscalatedReviewsResponse>("/api/queue/escalated");
      setEscalated(r.records);
      setEscalatedFailed(false);
    } catch {
      setEscalatedFailed(true);
    }
  }, []);

  // Initial load uses the promise form (not an awaited call in the effect body)
  // so the lint rule against cascading renders stays satisfied.
  useEffect(() => {
    api<OpenResponse>("/api/queue")
      .then((r) => { setOpen(r.open); setError(null); })
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load the queue"));
    api<ResolvedReviewsResponse>("/api/queue/resolved")
      .then((r) => { setResolved(r.records); setResolvedFailed(false); })
      .catch(() => setResolvedFailed(true));
    api<EscalatedReviewsResponse>("/api/queue/escalated")
      .then((r) => { setEscalated(r.records); setEscalatedFailed(false); })
      .catch(() => setEscalatedFailed(true));
  }, []);

  // The reviewer directory needs clinical_write; a read-only role gets a 403
  // here, which simply leaves the select empty and shows the message.
  useEffect(() => {
    api<{ reviewers: Reviewer[] }>("/api/queue/reviewers")
      .then((r) => setReviewers(r.reviewers))
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load reviewers"));
  }, []);

  const loadDetail = useCallback(async (prescriptionId: string) => {
    setActiveId(prescriptionId);
    try {
      const [s, h] = await Promise.all([
        api<QueueStatusResponse>(`/api/queue?prescriptionId=${encodeURIComponent(prescriptionId)}`),
        api<HistoryResponse>(`/api/queue/history?prescriptionId=${encodeURIComponent(prescriptionId)}`),
      ]);
      setStatus(s);
      setHistory(h);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load the queue detail");
    }
  }, []);

  async function resolve(item: OpenItem, accepted: boolean) {
    setBusy(true);
    setNotice(null);
    try {
      const r = await post<{ status: string; verdict?: string }>("/api/queue", {
        prescriptionId: item.prescriptionId,
        fieldIndex: item.fieldIndex,
        accepted,
        brandText: accepted && brand.trim() ? brand.trim() : undefined,
        note: note.trim() || undefined,
      });
      setNotice(
        r.status === "already_resolved"
          ? "Already resolved — the first transition won; the replay was refused."
          : accepted
            ? `Field confirmed. Prescription re-screened → verdict ${r.verdict}.`
            : "Field rejected — the read is withdrawn and the plan stays blocked."
      );
      setBrand("");
      setNote("");
      await refreshResolved();
      await refreshEscalated();
      const remaining = await refreshOpen();
      if (activeId && !remaining.some((o) => o.prescriptionId === activeId)) {
        await loadDetail(activeId);
      } else if (activeId) {
        await loadDetail(activeId);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Resolve failed");
    } finally {
      setBusy(false);
    }
  }

  async function assign(item: OpenItem, assigneeId: string) {
    setBusy(true);
    setNotice(null);
    try {
      await post<{ assignedToId: string | null }>("/api/queue/assign", {
        prescriptionId: item.prescriptionId,
        fieldIndex: item.fieldIndex,
        assigneeId: assigneeId || null,
      });
      setNotice(assigneeId ? "Reviewer assigned." : "Assignment cleared.");
      await refreshOpen();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Assignment failed");
    } finally {
      setBusy(false);
    }
  }

  async function loadComments(item: OpenItem) {
    try {
      const r = await api<CommentsResponse>(
        `/api/queue/comment?prescriptionId=${encodeURIComponent(item.prescriptionId)}&fieldIndex=${item.fieldIndex}`,
      );
      const k = keyOf(item);
      setCommentsByKey((m) => ({ ...m, [k]: r.comments }));
      setOpenComments((m) => ({ ...m, [k]: true }));
      setActiveKey(k);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load comments");
    }
  }

  async function addComment(item: OpenItem) {
    if (activeKey !== keyOf(item)) return;
    setBusy(true);
    setNotice(null);
    try {
      await post<{ comment: ReviewerComment }>("/api/queue/comment", {
        prescriptionId: item.prescriptionId,
        fieldIndex: item.fieldIndex,
        body: commentText,
      });
      setNotice("Comment recorded.");
      setCommentText("");
      const r = await api<CommentsResponse>(
        `/api/queue/comment?prescriptionId=${encodeURIComponent(item.prescriptionId)}&fieldIndex=${item.fieldIndex}`,
      );
      const k = keyOf(item);
      setCommentsByKey((m) => ({ ...m, [k]: r.comments }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not add the comment");
    } finally {
      setBusy(false);
    }
  }

  async function escalate(item: OpenItem, escalated: boolean) {
    if (escalated && activeKey !== keyOf(item)) return;
    setBusy(true);
    setNotice(null);
    setError(null);
    try {
      await post("/api/queue/escalate", {
        prescriptionId: item.prescriptionId,
        fieldIndex: item.fieldIndex,
        escalated,
        reason: escalated ? escalationReason : "",
      });
      setNotice(escalated ? "Queue item flagged for escalation." : "Escalation cleared.");
      if (escalated) setEscalationReason("");
      await refreshOpen();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update the escalation flag");
    } finally {
      setBusy(false);
    }
  }

  if (error && !open) {
    return <div className="vy-hairline-card p-6 text-sm vy-sev-severe">{error}</div>;
  }
  if (!open) {
    // Header card plus three queue cards: the count is a guess about the shape,
    // not about the data, and a queue that lands shorter only shifts once.
    return (
      <div className="space-y-6">
        <SkeletonCard className="flex items-end justify-between gap-4">
          <div className="max-w-3xl space-y-2">
            <Skeleton className="h-2.5 w-40" />
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-4/5" />
          </div>
          <Skeleton className="h-9 w-10 shrink-0" />
        </SkeletonCard>
        <div className="space-y-3">
          {Array.from({ length: 3 }, (_, i) => (
            <SkeletonCard key={i}>
              <SkeletonHeading />
              <SkeletonRows count={2} />
            </SkeletonCard>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="vy-hairline-card p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="vy-eyebrow">Pharmacist review console</p>
            <p className="mt-1 max-w-3xl text-xs text-muted-foreground">
              Every field the confidence gate routed to the human-confirmation band. While any row here is
              <strong className="text-foreground"> pending</strong>, the prescription cannot generate a therapy plan —
              the block is enforced in the plan transaction, not in the UI.
            </p>
          </div>
          <div className="text-right">
            <p className="vy-numeral vy-serif text-4xl" style={{ color: open.length ? "var(--vy-clay)" : "var(--vy-safe)" }}>{open.length}</p>
            <p className="vy-numeral text-xs text-muted-foreground">open item{open.length === 1 ? "" : "s"}</p>
          </div>
        </div>
        <div className="mt-3 flex flex-col">
          <StatusLine text={notice} />
          <AlertLine text={error} />
        </div>
      </div>

      {open.length === 0 ? (
        <EmptyState title="Queue clear">
          No readings are waiting for a human. Run a verification with an unknown or low-confidence line to see the
          gate route a field here.
        </EmptyState>
      ) : (
        <div className="space-y-3">
          {open.map((item) => {
            const isActive = activeId === item.prescriptionId;
            const isRegimenRow = item.fieldIndex === 0;
            return (
              <div key={item.id} className="vy-hairline-card p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="vy-eyebrow">
                      {isRegimenRow ? "Regimen escalation" : `Field ${item.fieldIndex}`} · {item.prescription.verdict}
                    </p>
                    <p className="mt-1 font-mono text-sm">{item.rawText || "(empty read)"}</p>
                    <p className="mt-1 text-xs vy-sev-moderate">{item.why}</p>
                    {item.escalatedAt && (
                      <p className="mt-1 text-xs vy-sev-moderate">
                        <strong>Flagged for escalation:</strong> {item.escalationReason}
                      </p>
                    )}
                  </div>
                  <div className="text-right vy-numeral text-xs text-muted-foreground">
                    <div>fused {item.fused.toFixed(3)}</div>
                    <div>band {item.band}</div>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2">
                  {!isRegimenRow && (
                  <input
                    aria-label={`Corrected brand for field ${item.fieldIndex}`}
                    value={isActive ? brand : ""}
                    onFocus={() => { setActiveId(item.prescriptionId); }}
                    onChange={(e) => { setActiveId(item.prescriptionId); setBrand(e.target.value); }}
                    placeholder="corrected brand (optional)"
                    className="rounded-full border bg-background px-3 py-1.5 text-xs outline-none focus:ring-2 focus:ring-[color:var(--ring)]"
                  />
                  )}
                  <input
                    aria-label={`Resolution note for field ${item.fieldIndex}`}
                    value={isActive ? note : ""}
                    onChange={(e) => { setActiveId(item.prescriptionId); setNote(e.target.value); }}
                    placeholder="reason code / note"
                    className="rounded-full border bg-background px-3 py-1.5 text-xs outline-none focus:ring-2 focus:ring-[color:var(--ring)]"
                  />
                  <button
                    disabled={busy}
                    onClick={() => resolve(item, true)}
                    className="rounded-full px-4 py-1.5 text-xs font-semibold text-white transition-transform hover:scale-[1.02] disabled:opacity-40"
                    style={{ background: "var(--vy-pine)" }}
                  >
                    {isRegimenRow ? "Accept residual uncertainty" : "Confirm read"}
                  </button>
                  <button
                    disabled={busy}
                    onClick={() => resolve(item, false)}
                    className="rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors hover:bg-secondary disabled:opacity-40"
                  >
                    {isRegimenRow ? "Reject prescription" : "Reject read"}
                  </button>
                  <button
                    onClick={() => loadDetail(item.prescriptionId)}
                    className="rounded-full border px-4 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-secondary"
                  >
                    Audit trail
                  </button>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <select
                    aria-label={`Assign field ${item.fieldIndex} to a clinical reviewer`}
                    value={item.assignedToId ?? ""}
                    disabled={busy}
                    onChange={(e) => {
                      setActiveKey(keyOf(item));
                      void assign(item, e.target.value);
                    }}
                    className="rounded-full border bg-background px-3 py-1.5 text-xs outline-none focus:ring-2 focus:ring-[color:var(--ring)] disabled:opacity-40"
                  >
                    <option value="">Unassigned</option>
                    {item.assignedToId && !reviewers.some((r) => r.id === item.assignedToId) && (
                      <option value={item.assignedToId}>{item.assignedToId}</option>
                    )}
                    {reviewers.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.email} ({r.role})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => { void loadComments(item); }}
                    className="rounded-full border px-4 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-secondary"
                  >
                    Comments
                  </button>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <input
                    aria-label={`Escalation reason for field ${item.fieldIndex}`}
                    value={activeKey === keyOf(item) ? escalationReason : ""}
                    maxLength={1000}
                    onFocus={() => setActiveKey(keyOf(item))}
                    onChange={(e) => {
                      setActiveKey(keyOf(item));
                      setEscalationReason(e.target.value);
                    }}
                    placeholder="escalation reason"
                    className="min-w-0 flex-1 rounded-full border bg-background px-3 py-1.5 text-xs outline-none focus:ring-2 focus:ring-[color:var(--ring)]"
                  />
                  <button
                    type="button"
                    disabled={busy || activeKey !== keyOf(item) || !escalationReason.trim()}
                    onClick={() => { void escalate(item, true); }}
                    className="rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors hover:bg-secondary disabled:opacity-40"
                  >
                    Flag for escalation
                  </button>
                  {item.escalatedAt && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => { void escalate(item, false); }}
                      className="rounded-full border px-4 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-secondary disabled:opacity-40"
                    >
                      Clear escalation
                    </button>
                  )}
                </div>

                {openComments[keyOf(item)] && (
                  <div className="vy-fade-up mt-3 rounded-lg border p-4">
                    <p className="vy-eyebrow">Reviewer comments · field {item.fieldIndex}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <input
                        aria-label={`Comment on field ${item.fieldIndex}`}
                        value={activeKey === keyOf(item) ? commentText : ""}
                        maxLength={2000}
                        onFocus={() => setActiveKey(keyOf(item))}
                        onChange={(e) => {
                          setActiveKey(keyOf(item));
                          setCommentText(e.target.value);
                        }}
                        placeholder="reviewer note"
                        className="min-w-0 flex-1 rounded-full border bg-background px-3 py-1.5 text-xs outline-none focus:ring-2 focus:ring-[color:var(--ring)]"
                      />
                      <button
                        type="button"
                        disabled={busy || !(activeKey === keyOf(item) && commentText.trim())}
                        onClick={() => { void addComment(item); }}
                        className="rounded-full px-4 py-1.5 text-xs font-semibold text-white transition-transform hover:scale-[1.02] disabled:opacity-40"
                        style={{ background: "var(--vy-pine)" }}
                      >
                        Add comment
                      </button>
                    </div>
                    {(commentsByKey[keyOf(item)] ?? []).length > 0 ? (
                      <ol className="mt-2 space-y-1 text-[11px] text-muted-foreground">
                        {(commentsByKey[keyOf(item)] ?? []).map((c) => (
                          <li key={c.id} className="whitespace-pre-wrap break-words">
                            {c.createdAt} · {c.authorRole}
                            {c.authorId ? ` (${c.authorId.slice(0, 8)}…)` : ""}: {c.body}
                          </li>
                        ))}
                      </ol>
                    ) : (
                      <p className="mt-2 text-[11px] text-muted-foreground">No comments yet.</p>
                    )}
                  </div>
                )}

                {isActive && status && (
                  <div className="vy-fade-up mt-4 rounded-lg border p-4">
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs vy-numeral">
                      <span>pending {status.pending}</span>
                      <span className="vy-sev-pass">confirmed {status.confirmed}</span>
                      <span className="vy-sev-severe">rejected {status.rejected}</span>
                      <span className={status.blocked ? "vy-sev-moderate" : "vy-sev-pass"}>
                        plan {status.blocked ? "BLOCKED" : "unlocked"}
                      </span>
                    </div>
                    <table className="mt-3 w-full text-left text-xs">
                      <thead className="text-muted-foreground">
                        <tr>
                          <th className="py-1 font-medium">field</th>
                          <th className="py-1 font-medium">read</th>
                          <th className="py-1 font-medium">fused</th>
                          <th className="py-1 font-medium">state</th>
                          <th className="py-1 font-medium">actor</th>
                        </tr>
                      </thead>
                      <tbody className="vy-numeral">
                        {status.items.map((i) => (
                          <tr key={i.fieldIndex} className="border-t">
                            <td className="py-1.5">{i.fieldIndex}</td>
                            <td className="py-1.5 font-mono">{i.resolvedBrand ?? i.rawText}</td>
                            <td className="py-1.5">{i.fused.toFixed(3)}</td>
                            <td className={`py-1.5 font-semibold ${STATE_STYLE[i.state] ?? ""}`}>{i.state}</td>
                            <td className="py-1.5">{i.actor}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {history && history.transitions.length > 0 && (
                      <ol className="mt-3 space-y-1 text-[11px] text-muted-foreground">
                        {history.transitions.map((t, i) => (
                          <li key={i} className="vy-numeral">
                            {t.createdAt} · field {t.fieldIndex}: {t.fromState} → {t.toState} by {t.actor}
                            {t.note ? ` — ${t.note}` : ""}
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <section aria-labelledby="resolved-reviews-heading" className="vy-hairline-card p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="resolved-reviews-heading" className="vy-serif text-lg">
              Resolved reviews
            </h2>
            <p className="mt-1 max-w-3xl text-xs text-muted-foreground">
              Append-only terminal decisions for the served patient, newest first. The first transition wins; a
              resolved read is never re-mutated.
            </p>
          </div>
          {resolved && (
            <p className="vy-numeral text-xs text-muted-foreground">
              {resolved.length} record{resolved.length === 1 ? "" : "s"}
            </p>
          )}
        </div>
        {resolvedFailed ? (
          <p className="mt-3 text-sm text-muted-foreground">Resolved review records are unavailable right now.</p>
        ) : resolved === null ? (
          <div className="mt-3" aria-busy="true">
            <SkeletonRows count={2} />
          </div>
        ) : resolved.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">No resolved reviews yet.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {resolved.map((record) => (
              <li key={record.id} className="border-b pb-2 text-xs last:border-0 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold">
                    {record.state === "confirmed" ? "Confirmed" : "Rejected"} · field {record.fieldIndex}
                  </span>
                  <span className="vy-numeral text-muted-foreground">
                    {new Date(record.resolvedAt).toLocaleString("en-IN", {
                      day: "numeric",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </div>
                <p className="mt-1 font-mono">
                  {record.rawText || "(empty read)"}
                  {record.resolvedBrand ? ` → ${record.resolvedBrand}` : ""}
                </p>
                <p className="mt-1 text-muted-foreground">
                  {record.actorRole ?? "reviewer"}
                  {record.actorId ? ` (${record.actorId.slice(0, 8)}…)` : ` (${record.actor})`}
                  {record.note ? ` — ${record.note}` : ""}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="escalated-reviews-heading" className="vy-hairline-card p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="escalated-reviews-heading" className="vy-serif text-lg">
              Escalated reviews
            </h2>
            <p className="mt-1 max-w-3xl text-xs text-muted-foreground">
              Pending queue items flagged for escalation for the served patient, newest first. The flag is
              workflow state only — it does not resolve the field or unblock a plan.
            </p>
          </div>
          {escalated && (
            <p className="vy-numeral text-xs text-muted-foreground">
              {escalated.length} record{escalated.length === 1 ? "" : "s"}
            </p>
          )}
        </div>
        {escalatedFailed ? (
          <p className="mt-3 text-sm text-muted-foreground">Escalated reviews are unavailable right now.</p>
        ) : escalated === null ? (
          <div className="mt-3" aria-busy="true">
            <SkeletonRows count={2} />
          </div>
        ) : escalated.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">No escalated reviews.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {escalated.map((record) => (
              <li key={record.id} className="border-b pb-2 text-xs last:border-0 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold">Escalated · field {record.fieldIndex}</span>
                  <span className="vy-numeral text-muted-foreground">
                    {new Date(record.escalatedAt).toLocaleString("en-IN", {
                      day: "numeric",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </div>
                <p className="mt-1 font-mono">{record.rawText || "(empty read)"}</p>
                <p className="mt-1 text-muted-foreground">
                  {record.escalatedByRole ?? "reviewer"}
                  {record.escalatedById ? ` (${record.escalatedById.slice(0, 8)}…)` : ""}
                  {record.reason ? ` — ${record.reason}` : ""}
                </p>
                {record.routedToRole && (
                  <p className="mt-1 text-muted-foreground">
                    Routed to {record.routedToRole}
                    {record.routedToId ? ` (${record.routedToId.slice(0, 8)}…)` : ""}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="text-center text-xs text-muted-foreground">
        Single-transition law: a resolved field can never be resolved again. Replays return
        <span className="vy-numeral"> already_resolved</span> as protocol, not an error.
      </p>
    </div>
  );
}
