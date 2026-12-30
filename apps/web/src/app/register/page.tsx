import type { Metadata } from "next";
import Link from "next/link";
import { RegisterForm } from "@/components/auth/register-form";

export const metadata: Metadata = {
  title: "Create your organisation",
  robots: { index: false, follow: false },
};

/** Public organisation registration page (P8-1). */
export default function RegisterPage() {
  return (
    <main id="main" className="min-h-screen">
      <header className="mx-auto flex max-w-lg items-center justify-between px-6 pt-8">
        <Link href="/" className="vy-serif text-lg">
          Vaidya
        </Link>
        <span className="vy-eyebrow">Register</span>
      </header>
      <RegisterForm />
    </main>
  );
}
