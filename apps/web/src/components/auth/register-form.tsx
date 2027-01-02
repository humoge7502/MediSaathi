"use client";

/**
 * Organisation registration form (public page /register, P8-1).
 *
 * The API is the authority: POST /api/auth/register creates the organisation
 * and its first owner and sets the HttpOnly session cookie. This form only
 * checks the fields are present and the two password entries match, shows the
 * API's refusal through AlertLine, and opens the workspace on success.
 */
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { post } from "@/lib/client";
import { AlertLine, StatusLine } from "@/components/ui/status-line";

export function RegisterForm() {
  const router = useRouter();
  const [organizationName, setOrganizationName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    setError(null);
    if (password !== confirm) {
      setError("The two password entries do not match.");
      return;
    }
    setBusy(true);
    try {
      await post("/api/auth/register", {
        organizationName: organizationName.trim(),
        email: email.trim(),
        password,
      });
      setNotice("Organisation created. Opening the workspace…");
      setPassword("");
      setConfirm("");
      router.push("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create the organisation");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mx-auto max-w-lg px-6 py-16">
      <p className="vy-eyebrow">New clinic</p>
      <h1 className="vy-serif mt-2 text-3xl">Create your organisation</h1>
      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
        This creates a new organisation and your owner account. You can invite colleagues, set up
        branches and add patients from the workspace afterwards.
      </p>

      <div className="mt-4 flex flex-col">
        <StatusLine text={notice} />
        <AlertLine text={error} />
      </div>

      <form onSubmit={submit} className="mt-6 space-y-4">
        <div>
          <label htmlFor="register-org" className="text-xs font-medium">
            Organisation name
          </label>
          <input
            id="register-org"
            type="text"
            autoComplete="organization"
            required
            maxLength={120}
            value={organizationName}
            onChange={(e) => setOrganizationName(e.target.value)}
            className="mt-1 w-full rounded-full border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[color:var(--ring)]"
          />
        </div>
        <div>
          <label htmlFor="register-email" className="text-xs font-medium">
            Your email
          </label>
          <input
            id="register-email"
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 w-full rounded-full border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[color:var(--ring)]"
          />
        </div>
        <div>
          <label htmlFor="register-password" className="text-xs font-medium">
            Password
          </label>
          <input
            id="register-password"
            type="password"
            autoComplete="new-password"
            required
            minLength={12}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-describedby="register-password-hint"
            className="mt-1 w-full rounded-full border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[color:var(--ring)]"
          />
          <p id="register-password-hint" className="mt-1 text-xs text-muted-foreground">
            At least 12 characters. Do not reuse your email or an obvious word.
          </p>
        </div>
        <div>
          <label htmlFor="register-confirm" className="text-xs font-medium">
            Confirm password
          </label>
          <input
            id="register-confirm"
            type="password"
            autoComplete="new-password"
            required
            minLength={12}
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            className="mt-1 w-full rounded-full border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[color:var(--ring)]"
          />
        </div>
        <button
          type="submit"
          disabled={busy || !organizationName.trim() || !email.trim() || !password || !confirm}
          className="rounded-full px-5 py-2 text-sm font-semibold text-white transition-transform hover:scale-[1.02] disabled:opacity-40"
          style={{ background: "var(--vy-pine)" }}
        >
          {busy ? "Creating…" : "Create organisation"}
        </button>
      </form>

      <p className="mt-5 text-xs leading-relaxed text-muted-foreground">
        Already have an account?{" "}
        <Link href="/login" className="underline underline-offset-4 hover:text-foreground">
          Sign in
        </Link>{" "}
        ·{" "}
        <Link href="/" className="underline underline-offset-4 hover:text-foreground">
          Back to home
        </Link>
      </p>
    </section>
  );
}
