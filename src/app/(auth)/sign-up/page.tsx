import type { Metadata } from "next";
import { Suspense } from "react";
import { googleEnabled } from "@/auth.config";
import { AuthForm } from "@/components/auth/auth-form";

export const metadata: Metadata = { title: "Create account" };

export default function Page() {
  return (
    <div className="mx-auto max-w-sm px-4 py-16">
      <h1 className="mb-8 font-heading text-3xl font-bold tracking-tight">Join the rave</h1>
      <Suspense>
        <AuthForm mode="sign-up" googleEnabled={googleEnabled} />
      </Suspense>
    </div>
  );
}
