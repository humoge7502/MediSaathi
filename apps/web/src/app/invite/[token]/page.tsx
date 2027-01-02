import type { Metadata } from "next";
import Link from "next/link";
import { InviteAccept } from "@/components/invite-accept";

export const metadata: Metadata = {
  title: "Accept staff invitation",
  robots: { index: false, follow: false },
};

/**
 * Public invitation acceptance page. The token is in the path and is the
 * credential; the client component posts it with the chosen password to
 * /api/auth/accept-invite (which sets the session cookie on success).
 */
export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (
    <main id="main" className="min-h-screen">
      <header className="mx-auto flex max-w-lg items-center justify-between px-6 pt-8">
        <Link href="/" className="vy-serif text-lg">
          Vaidya
        </Link>
        <span className="vy-eyebrow">Staff onboarding</span>
      </header>
      <InviteAccept token={token} />
    </main>
  );
}
