import type { Metadata } from "next";
import Link from "next/link";
import { LoginForm } from "@/components/auth/login-form";

export const metadata: Metadata = {
  title: "Sign in",
  robots: { index: false, follow: false },
};

/**
 * Public sign-in page. `next` is accepted only as a local absolute path — it
 * can never become an open redirect to another origin.
 */
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const params = await searchParams;
  const raw = params.next;
  const candidate = Array.isArray(raw) ? raw[0] : raw;
  const next =
    typeof candidate === "string" && candidate.startsWith("/") && !candidate.startsWith("//")
      ? candidate
      : "/";

  return (
    <main id="main" className="min-h-screen">
      <header className="mx-auto flex max-w-lg items-center justify-between px-6 pt-8">
        <Link href="/" className="vy-serif text-lg">
          Vaidya
        </Link>
        <span className="vy-eyebrow">Sign in</span>
      </header>
      <LoginForm next={next} />
    </main>
  );
}
