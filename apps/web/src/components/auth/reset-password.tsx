"use client";

/**
 * Public password-reset acceptance form (/reset/[token]).
 *
 * The one-time token comes from an administrator-issued link. The API revokes
 * sessions and creates no session of its own; the user signs in afterwards.
 * Success goes through StatusLine and failures through AlertLine.
 */
import { useState } from "react";
import Link from "next/link";
import { post } from "@/lib/client";
import { AlertLine, StatusLine } from "@/components/ui/status-line";

const MIN_PASSWORD = 12;

export function ResetPassword({ token }: { token: string }) {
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
      await post("/api/auth/reset-password", { token, password });
      setDone(true);
      setNotice("Password reset. Sign in with your new password.");
      setPassword("");
      setConfirm("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reset the password");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mx-auto max-w-lg px-6 py-16">
      <p className="vy-eyebrow">Account recovery</p>
      <h1 className="vy-serif mt-2 text-3xl">Choose a new password</h1>
      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
        Use the one-time link from your clinic administrator. It expires after 30 minutes and works once. After the
        reset you will sign in again with the new password.
      </p>

      <div className="mt-4 flex flex-col">
        <StatusLine text={notice} />
        <AlertLine text={error} />
      </div>

      {done ? (
        <div className="mt-6">
          <p className="text-sm">Your password has been changed and existing sessions were signed out.</p>
          <Link
            href="/login"
            className="mt-4 inline-block rounded-full px-5 py-2 text-sm font-semibold text-white"
            style={{ background: "var(--vy-pine)" }}
          >
            Sign in →
          </Link>
        </div>
      ) : (
        <form onSubmit={submit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="reset-password" className="text-xs font-medium">
              New password
            </label>
            <input
              id="reset-password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-full border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[color:var(--ring)]"
              aria-describedby="reset-password-hint"
            />
            <p id="reset-password-hint" className="mt-1 text-[11px] text-muted-foreground">
              At least {MIN_PASSWORD} characters, not a single repeated character or a simple sequence.
            </p>
          </div>
          <div>
            <label htmlFor="reset-confirm" className="text-xs font-medium">
              Confirm new password
            </label>
            <input
              id="reset-confirm"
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
            {busy ? "Resetting…" : "Reset password"}
          </button>
        </form>
      )}
    </section>
  );
}
