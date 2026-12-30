"use client";

/** Verify panel — paste a prescription, run the pipeline, inspect the verdict. */

import { useState } from "react";
import { post, SAMPLE_RX, type VerifyResult, CONTEXT_LABELS } from "@/lib/client";
import { Button } from "@/components/ui/button";
import { AlertLine, StatusLine } from "@/components/ui/status-line";

const SEV_STYLE: Record<string, { cls: string; label: string }> = {
  severe: { cls: "vy-banner-severe", label: "SEVERE" },
  moderate: { cls: "vy-banner-moderate", label: "MODERATE" },
  mild: { cls: "vy-banner-neutral", label: "NOTE" },
  none: { cls: "vy-banner-neutral", label: "NOTE" },
};

const VERDICT_STYLE: Record<string, { cls: string; label: string }> = {
  pass: { cls: "vy-banner-pass", label: "All checks passed" },
  interaction: { cls: "vy-banner-severe", label: "Interaction found" },
  combination: { cls: "vy-banner-severe", label: "Dangerous combination" },
  contraindication: { cls: "vy-banner-severe", label: "Contraindication" },
  duplicate: { cls: "vy-banner-moderate", label: "Duplicate medicine" },
  confirm_queue: { cls: "vy-banner-moderate", label: "Confirmation needed" },
  refused: { cls: "vy-banner-neutral", label: "Refused — by design" },
};

/**
 * The one sentence a screen reader gets when the pipeline lands.
 *
 * It is a summary, not a transcript: the verdict, the confidence, how much is
 * behind it and whether the plan is blocked. Everything below it stays ordinary
 * sequential content, which is what makes the panel readable twice — as a human
 * scanning the cards and as a listener hearing one line.
 */
function announce(r: VerifyResult): string {
  const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;
  const parts = [
    `${VERDICT_STYLE[r.verdict]?.label ?? r.verdict} at ${Math.round(r.confidence * 100)}% confidence`,
    `${plural(r.confirmed.length, "medicine")} confirmed`,
    plural(r.findings.length, "finding"),
  ];
  if (r.confirmQueue.length > 0) parts.push(`${plural(r.confirmQueue.length, "read")} awaiting a human, plan blocked`);
  if (r.regimen && r.regimen.activeCount > 0) parts.push(`regimen screen ${r.regimen.verdict}`);
  return `Verification finished: ${parts.join("; ")}.`;
}

export function VerifyPanel({ onPlanStarted }: { onPlanStarted: () => void }) {
  const [text, setText] = useState("");
  const [contexts, setContexts] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<VerifyResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [planMsg, setPlanMsg] = useState<string | null>(null);
  const [planErr, setPlanErr] = useState<string | null>(null);
  const [planBusy, setPlanBusy] = useState(false);

  async function run() {
    setBusy(true);
    setError(null);
    setResult(null);
    setPlanMsg(null);
    setPlanErr(null);
    try {
      const r = await post<VerifyResult>("/api/verify", { text, contexts });
      setResult(r);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Verification failed");
    } finally {
      setBusy(false);
    }
  }

  async function startPlan() {
    if (!result?.prescriptionId) return;
    setPlanBusy(true);
    setPlanMsg(null);
    setPlanErr(null);
    try {
      const r = await post<{ planId: string; medications: number; dosesScheduled: number }>("/api/plans", {
        prescriptionId: result.prescriptionId,
      });
      setPlanMsg(`Plan started — ${r.medications} medicines, ${r.dosesScheduled} doses scheduled. See the Today tab.`);
      onPlanStarted();
    } catch (e) {
      setPlanErr(e instanceof Error ? e.message : "Could not start plan");
    } finally {
      setPlanBusy(false);
    }
  }

  function toggleContext(code: string) {
    setContexts((prev) => (prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]));
  }

  const vs = result ? VERDICT_STYLE[result.verdict] : null;

  return (
    <div className="grid gap-6 lg:grid-cols-[1.05fr_1fr]">
      {/* -------- input -------- */}
      <div className="space-y-4">
        <div className="vy-hairline-card p-5">
          <label htmlFor="rx-text" className="vy-eyebrow">Prescription text</label>
          <textarea
            id="rx-text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={7}
            placeholder={"e.g.\nTelma 40 mg OD 30 days\nGlycomet 500 mg BD 30 days"}
            className="vy-scroll mt-3 w-full resize-none rounded-lg border bg-background p-4 font-mono text-sm leading-relaxed outline-none focus:ring-2 focus:ring-[color:var(--ring)]"
          />
          <div className="mt-3 flex flex-wrap gap-2">
            {SAMPLE_RX.map((s) => (
              <button
                key={s.id}
                onClick={() => { setText(s.text); setContexts(s.contexts); setResult(null); setPlanMsg(null); setPlanErr(null); }}
                className="rounded-full border px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        <div className="vy-hairline-card p-5">
          <p className="vy-eyebrow">Additional visit context</p>
          <p className="mt-1 text-xs text-muted-foreground">
            The selected patient profile&apos;s age and stored contexts are applied automatically.
            Add any visit-specific context here.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {CONTEXT_LABELS.map((c) => (
              <button
                key={c.code}
                onClick={() => toggleContext(c.code)}
                aria-pressed={contexts.includes(c.code)}
                className={`rounded-full border px-3 py-1.5 text-xs transition-colors ${contexts.includes(c.code) ? "text-white" : "text-muted-foreground hover:bg-secondary"}`}
                style={contexts.includes(c.code) ? { background: "var(--vy-pine)", borderColor: "var(--vy-pine)" } : {}}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>

        <Button
          onClick={run}
          disabled={busy || text.trim().length < 3}
          className="w-full rounded-full py-6 text-sm font-semibold"
          style={{ background: busy ? "var(--muted)" : "var(--vy-pine)" }}
        >
          {busy ? "Running the pipeline…" : "Run verification"}
        </Button>
        <StatusLine text={result ? announce(result) : null} />
        <AlertLine text={error} />
      </div>

      {/* -------- result -------- */}
      {/* Not a live region on purpose. Pointing aria-live at this column made the
          screen reader re-read the whole verdict — every medicine, finding and
          queue row — on each mutation inside it, including the plan line
          appended below. One sentence is announced, from the slot above. */}
      <div className="space-y-4">
        {!result && !busy && (
          <div className="vy-hairline-card flex h-full min-h-72 flex-col items-center justify-center p-10 text-center">
            {/* Decorative watermark: aria-hidden (not content for screen
                readers) and tinted deep enough to clear the 3:1 large-text
                contrast floor — the axe gate (TD-4) scans it as visible text. */}
            <div
              aria-hidden="true"
              className="vy-serif text-5xl italic"
              style={{ color: "var(--vy-watermark)" }}
            >
              Rx
            </div>
            <p className="mt-4 max-w-xs text-sm text-muted-foreground">
              Run a verification. The verdict, every finding, the confidence gate and the plan button all appear here.
            </p>
          </div>
        )}

        {result && vs && (
          <div className="vy-fade-up space-y-4">
            <div className={`vy-hairline-card p-5 ${vs.cls}`}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="vy-eyebrow">Verdict</p>
                  <p className="vy-serif mt-1 text-2xl">{vs.label}</p>
                </div>
                <div className="text-right vy-numeral">
                  <div className="text-2xl font-semibold">{Math.round(result.confidence * 100)}%</div>
                  <div className="text-xs text-muted-foreground">confidence</div>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground vy-numeral">
                <span>perception: {result.extractionEngine}</span>
                <span>engine: {result.engineMs ?? "?"} ms</span>
                <span>pipeline: {result.pipelineMs ?? "?"} ms</span>
                <span>snapshot: {result.snapshot ?? "—"}</span>
              </div>
              {result.extractionNote && (
                <p className="mt-3 rounded-md border bg-background/60 px-3 py-2 text-xs text-muted-foreground">{result.extractionNote}</p>
              )}
            </div>

            {result.confirmed.length > 0 && (
              <div className="vy-hairline-card p-5">
                <p className="vy-eyebrow">Confirmed medications ({result.confirmed.length})</p>
                <ul className="mt-3 space-y-2">
                  {result.confirmed.map((m) => (
                    <li key={m.line} className="flex items-center justify-between gap-3 rounded-lg border bg-background/50 px-3 py-2 text-sm">
                      <div>
                        <span className="font-medium">{m.brand}</span>
                        <span className="ml-2 text-xs text-muted-foreground">{m.molecule}</span>
                      </div>
                      <div className="vy-numeral text-xs text-muted-foreground">
                        {[m.strengthMg != null ? `${m.strengthMg} mg` : null, m.frequency, m.durationDays ? `${m.durationDays}d` : null].filter(Boolean).join(" · ")}
                      </div>
                    </li>
                  ))}
                </ul>
                {Object.keys(result.aggregateDailyMg).length > 0 && (
                  <p className="mt-3 text-xs text-muted-foreground vy-numeral">
                    aggregate/day: {Object.entries(result.aggregateDailyMg).map(([k, v]) => `${k} ${Math.round(v)}mg`).join(" · ")}
                  </p>
                )}
              </div>
            )}

            {result.findings.length > 0 && (
              <div className="space-y-2">
                {result.findings.map((f, i) => {
                  const st = SEV_STYLE[f.severity] ?? SEV_STYLE.none;
                  const title =
                    f.kind === "interaction" ? `${f.a} × ${f.b}` :
                    f.kind === "combination" ? f.rule?.replace(/_/g, " ") :
                    f.kind === "contraindication" ? `${f.molecule} × ${f.condition?.replace(/_/g, " ")}` :
                    f.kind === "duplicate" ? `${f.molecule} × ${f.brands?.length} brands` :
                    `${f.molecule} dose`;
                  return (
                    <div key={i} className={`vy-hairline-card p-4 ${st.cls}`}>
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold capitalize">{title}</p>
                        <span className={`vy-numeral text-xs font-bold ${f.severity === "severe" ? "vy-sev-severe" : f.severity === "moderate" ? "vy-sev-moderate" : ""}`}>
                          {st.label}
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-muted-foreground">{f.mechanism ?? f.note}</p>
                      {f.source && <p className="mt-1 text-xs text-muted-foreground/70">source: {f.source}</p>}
                    </div>
                  );
                })}
              </div>
            )}

            {result.regimen && result.regimen.activeCount > 0 && (
              <div className={`vy-hairline-card p-5 ${result.regimen.queued ? "vy-banner-moderate" : "vy-banner-neutral"}`}>
                <p className="vy-eyebrow">Regimen screen (cross-prescription)</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Screened against {result.regimen.activeCount} active medicine
                  {result.regimen.activeCount === 1 ? "" : "s"} from the current plan — harms that only
                  exist because prescriptions compose are caught here, and read uncertainty that could
                  hide a harm queues instead of passing.
                </p>
                <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs vy-numeral text-muted-foreground">
                  <span>composed verdict: {result.regimen.verdict}</span>
                  <span>nominal: {result.regimen.nominalVerdict}</span>
                  <span>worst reachable: {result.regimen.worstVerdict}</span>
                  <span>fragility: {result.regimen.fragility.toFixed(2)}</span>
                  <span>worlds enumerated: {result.regimen.worlds}</span>
                </div>
                {result.regimen.findings.filter((f) => f.crossing).length > 0 && (
                  <ul className="mt-3 space-y-2">
                    {result.regimen.findings.filter((f) => f.crossing).map((f, i) => (
                      <li key={`rx-${i}`} className="rounded-lg border bg-background/50 px-3 py-2 text-sm">
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-medium">{f.molecules.join(" + ")}</p>
                          <span className="text-xs font-semibold text-muted-foreground">{f.kind}</span>
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">{f.mechanism}</p>
                        <p className="mt-1 text-[11px] text-muted-foreground/70 vy-numeral">
                          source: {f.source} · reaches {Math.round(f.mass * 100)}% of reads
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {result.confirmQueue.length > 0 && (
              <div className="vy-hairline-card p-5">
                <p className="vy-eyebrow">Confirm queue ({result.confirmQueue.length}) — plan blocked</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  These reads were not confident enough to automate. Each one must be resolved in the Review console
                  before a therapy plan can be started; the block is enforced in the plan transaction.
                </p>
                <ul className="mt-3 space-y-2">
                  {result.confirmQueue.map((c) => (
                    <li key={c.line} className="rounded-lg border px-3 py-2 text-sm">
                      <div className="flex flex-wrap items-baseline gap-2">
                        <span className="font-mono text-xs">{c.rawText}</span>
                        <span className="text-xs vy-sev-moderate">{c.reason}</span>
                      </div>
                      <div className="mt-1 vy-numeral text-[11px] text-muted-foreground">
                        {c.band && <span>band {c.band}</span>}
                        {c.fused != null && <span> · fused {c.fused.toFixed(3)}</span>}
                        {c.why && <span> · {c.why}</span>}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {result.prescriptionId && (
              <div className="vy-hairline-card p-5">
                <button
                  onClick={startPlan}
                  disabled={planBusy || result.verdict === "refused"}
                  className="w-full rounded-full py-3 text-sm font-semibold text-white transition-transform hover:scale-[1.01] disabled:opacity-40"
                  style={{ background: "var(--vy-clay)" }}
                >
                  {planBusy ? "Scheduling…" : "Start therapy plan from this prescription →"}
                </button>
                <StatusLine text={planMsg} className="mt-3" />
                <AlertLine text={planErr} className="mt-3" />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
