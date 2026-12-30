"use client";

/**
 * Login form (public page /login).
 *
 * The API is the authority: POST /api/auth/login sets the HttpOnly session
 * cookie. This form only validates the fields are present, shows the API's
 * refusal through AlertLine, and navigates to the caller-sanitised `next`
 * path after a successful sign-in.
 */
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { post } from "@/lib/client";
import { AlertLine, StatusLine } from "@/components/ui/status-line";

export function LoginForm({ next }: { next: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    setError(null);
    setBusy(true);
    try {
      await post("/api/auth/login", { email: email.trim(), password });
      setNotice("Signed in. Opening the workspace…");
      setPassword("");
      router.push(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mx-auto max-w-lg px-6 py-16">
      <p className="vy-eyebrow">Account</p>
      <h1 className="vy-serif mt-2 text-3xl">Sign in to Vaidya</h1>
      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
        Use the email and password for your clinic account. If your clinic uses the local demo opt-out, the workspace
        opens without this step.
      </p>

      <div className="mt-4 flex flex-col">
        <StatusLine text={notice} />
        <AlertLine text={error} />
      </div>

      <form onSubmit={submit} className="mt-6 space-y-4">
        <div>
          <label htmlFor="login-email" className="text-xs font-medium">
            Email
          </label>
          <input
            id="login-email"
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 w-full rounded-full border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[color:var(--ring)]"
          />
        </div>
        <div>
          <label htmlFor="login-password" className="text-xs font-medium">
            Password
          </label>
          <input
            id="login-password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 w-full rounded-full border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[color:var(--ring)]"
          />
        </div>
        <button
          type="submit"
          disabled={busy || !email.trim() || !password}
          className="rounded-full px-5 py-2 text-sm font-semibold text-white transition-transform hover:scale-[1.02] disabled:opacity-40"
          style={{ background: "var(--vy-pine)" }}
        >
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>

      <p className="mt-5 text-xs leading-relaxed text-muted-foreground">
        Forgot your password? Ask a clinic administrator to issue a one-time reset link.{" "}
        <Link href="/" className="underline underline-offset-4 hover:text-foreground">
          Back to home
        </Link>{" "}
        ·{" "}
        <Link href="/register" className="underline underline-offset-4 hover:text-foreground">
          Create an organisation
        </Link>
      </p>
    </section>
  );
}
