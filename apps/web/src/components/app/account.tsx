"use client";

/**
 * Account panel — password change and sign-out.
 *
 * Password change needs a real authenticated session; the API checks the
 * current password, applies the shared policy, revokes every session and
 * clears the cookie. This panel announces success through StatusLine and
 * failures through AlertLine like every other writer.
 */
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { post } from "@/lib/client";
import { AlertLine, StatusLine } from "@/components/ui/status-line";

const MIN_PASSWORD = 12;

export function AccountPanel() {
  const router = useRouter();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [done, setDone] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function change(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    setError(null);
    if (newPassword.length < MIN_PASSWORD) {
      setError(`Password must be at least ${MIN_PASSWORD} characters`);
      return;
    }
    if (newPassword !== confirm) {
      setError("Passwords do not match");
      return;
    }
    setBusy(true);
    try {
      await post("/api/account/password", { currentPassword, newPassword });
      setDone(true);
      setNotice("Password changed. All sessions were signed out — sign in again with your new password.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirm("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not change the password");
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    setNotice(null);
    setError(null);
    setSigningOut(true);
    try {
      await post("/api/auth/logout", {});
      setNotice("Signed out.");
      router.push("/login");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign out");
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="vy-hairline-card p-5">
        <p className="vy-eyebrow">Account</p>
        <p className="mt-1 max-w-3xl text-xs text-muted-foreground">
          Change the password for the signed-in clinic account. Every active session is signed out after a change; sign
          in again with the new password. This panel needs an authenticated account — the local demo&apos;s dev-open mode
          has no account.
        </p>
        <div className="mt-3 flex flex-col">
          <StatusLine text={notice} />
          <AlertLine text={error} />
        </div>
      </div>

      {done ? (
        <div className="vy-hairline-card p-5">
          <p className="text-sm">You have been signed out of every session.</p>
          <Link
            href="/login"
            className="mt-4 inline-block rounded-full px-5 py-2 text-sm font-semibold text-white"
            style={{ background: "var(--vy-pine)" }}
          >
            Sign in with your new password →
          </Link>
        </div>
      ) : (
        <form onSubmit={change} className="vy-hairline-card space-y-4 p-5">
          <h2 className="vy-serif text-lg">Change password</h2>
          <div>
            <label htmlFor="account-current-password" className="text-xs font-medium">
              Current password
            </label>
            <input
              id="account-current-password"
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="mt-1 w-full max-w-sm rounded-full border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[color:var(--ring)]"
            />
          </div>
          <div>
            <label htmlFor="account-new-password" className="text-xs font-medium">
              New password
            </label>
            <input
              id="account-new-password"
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="mt-1 w-full max-w-sm rounded-full border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[color:var(--ring)]"
              aria-describedby="account-password-hint"
            />
            <p id="account-password-hint" className="mt-1 text-[11px] text-muted-foreground">
              At least {MIN_PASSWORD} characters, not the account email, and different from the current password.
            </p>
          </div>
          <div>
            <label htmlFor="account-confirm-password" className="text-xs font-medium">
              Confirm new password
            </label>
            <input
              id="account-confirm-password"
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              className="mt-1 w-full max-w-sm rounded-full border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[color:var(--ring)]"
            />
          </div>
          <button
            type="submit"
            disabled={busy || !currentPassword || !newPassword}
            className="rounded-full px-5 py-2 text-sm font-semibold text-white transition-transform hover:scale-[1.02] disabled:opacity-40"
            style={{ background: "var(--vy-pine)" }}
          >
            {busy ? "Changing…" : "Change password"}
          </button>
        </form>
      )}

      <div className="vy-hairline-card flex flex-wrap items-center justify-between gap-3 p-5">
        <div>
          <h2 className="vy-serif text-lg">Sign out</h2>
          <p className="mt-1 text-xs text-muted-foreground">Revokes this session and returns to the sign-in page.</p>
        </div>
        <button
          type="button"
          disabled={signingOut}
          onClick={() => void signOut()}
          className="rounded-full border px-5 py-2 text-sm font-semibold transition-colors hover:bg-secondary disabled:opacity-40"
        >
          {signingOut ? "Signing out…" : "Sign out"}
        </button>
      </div>
    </div>
  );
}
