import type { Metadata } from "next";
import Link from "next/link";
import { ResetPassword } from "@/components/auth/reset-password";

export const metadata: Metadata = {
  title: "Reset password",
  robots: { index: false, follow: false },
};

/** Public password-reset page. The token is the credential; no session needed. */
export default async function ResetPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (
    <main id="main" className="min-h-screen">
      <header className="mx-auto flex max-w-lg items-center justify-between px-6 pt-8">
        <Link href="/" className="vy-serif text-lg">
          Vaidya
        </Link>
        <span className="vy-eyebrow">Account recovery</span>
      </header>
      <ResetPassword token={token} />
    </main>
  );
}
