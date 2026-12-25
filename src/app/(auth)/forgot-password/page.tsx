import type { Metadata } from "next";
import { ForgotPasswordForm } from "@/components/auth/password-reset-forms";

export const metadata: Metadata = { title: "Forgot password", robots: { index: false } };

export default function Page() {
  return (
    <div className="mx-auto max-w-sm px-4 py-16">
      <h1 className="mb-8 font-heading text-3xl font-bold tracking-tight">Forgot password?</h1>
      <ForgotPasswordForm />
    </div>
  );
}
