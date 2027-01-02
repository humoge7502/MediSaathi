"use client";

/**
 * Invitation acceptance form (public page /invite/[token]).
 *
 * The invitee arrives with the one-time token in the URL, chooses a password,
 * and POSTs to /api/auth/accept-invite. On success the API sets the session
 * cookie and the page tells the user their account is ready. The token is the
 * credential; no session is needed to render this page.
 *
 * It is a writer (it calls `post`), so it obeys the same status-message law as
 * every other writer: success goes through StatusLine (polite), failures
 * through AlertLine (assertive). No raw aria-live regions.
 */
import { useState } from "react";
import Link from "next/link";
import { post } from "@/lib/client";
import { AlertLine, StatusLine } from "@/components/ui/status-line";

const MIN_PASSWORD = 12;

export function InviteAccept({ token }: { token: string }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    setError(null);
    if (password.length < MIN_PASSWORD) {
      setError(`Password must be at least ${MIN_PASSWORD} characters`);
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match");
      return;
    }
    setBusy(true);
    try {
      await post<{ user: { email: string; role: string } }>("/api/auth/accept-invite", {
        token,
        password,
      });
      setDone(true);
      setNotice("Invitation accepted. You are signed in.");
      setPassword("");
      setConfirm("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not accept the invitation");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mx-auto max-w-lg px-6 py-16">
      <p className="vy-eyebrow">Staff invitation</p>
      <h1 className="vy-serif mt-2 text-3xl">Join your clinic on Vaidya</h1>
      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
        Choose a password to activate the account this invitation was sent for. It needs at least{" "}
        {MIN_PASSWORD} characters. You will be signed in once the invitation is accepted.
      </p>

      <div className="mt-4 flex flex-col">
        <StatusLine text={notice} />
        <AlertLine text={error} />
      </div>

      {done ? (
        <div className="mt-6">
          <p className="text-sm">Your account is ready. Open the workspace to start.</p>
          <Link
            href="/"
            className="mt-4 inline-block rounded-full px-5 py-2 text-sm font-semibold text-white"
            style={{ background: "var(--vy-pine)" }}
          >
            Open Vaidya →
          </Link>
        </div>
      ) : (
        <form onSubmit={submit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="invite-password" className="text-xs font-medium">
              Password
            </label>
            <input
              id="invite-password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-full border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[color:var(--ring)]"
              aria-describedby="invite-password-hint"
            />
            <p id="invite-password-hint" className="mt-1 text-[11px] text-muted-foreground">
              At least {MIN_PASSWORD} characters, not a single repeated character or a simple sequence.
            </p>
          </div>
          <div>
            <label htmlFor="invite-confirm" className="text-xs font-medium">
              Confirm password
            </label>
            <input
              id="invite-confirm"
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              className="mt-1 w-full rounded-full border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[color:var(--ring)]"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="rounded-full px-5 py-2 text-sm font-semibold text-white transition-transform hover:scale-[1.02] disabled:opacity-40"
            style={{ background: "var(--vy-pine)" }}
          >
            {busy ? "Accepting…" : "Accept invitation"}
          </button>
        </form>
      )}
    </section>
  );
}
