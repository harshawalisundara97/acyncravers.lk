import type { Metadata } from "next";
import { Suspense } from "react";
import { ResetPasswordForm } from "@/components/auth/password-reset-forms";

// The link's token is in the address: never pass it on to another site.
export const metadata: Metadata = { title: "Set a new password", robots: { index: false }, referrer: "no-referrer" };

export default function Page() {
  return (
    <div className="mx-auto max-w-sm px-4 py-16">
      <h1 className="mb-8 font-heading text-3xl font-bold tracking-tight">Set a new password</h1>
      <Suspense>
        <ResetPasswordForm />
      </Suspense>
    </div>
  );
}
