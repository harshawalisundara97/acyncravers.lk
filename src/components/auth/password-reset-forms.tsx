"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useActionState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { keepRefusedInput } from "@/components/ui/keep-input";
import { Label } from "@/components/ui/label";
import { requestPasswordReset, resetPassword, type ResetFormState } from "@/lib/auth/password-reset-actions";

const linkClass = "text-neon-cyan hover:underline";

function FormError({ children }: { children?: string }) {
  return children ? (
    <p role="alert" className="text-sm text-destructive">
      {children}
    </p>
  ) : null;
}

export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState<ResetFormState, FormData>(requestPasswordReset, undefined);
  if (state?.ok) {
    return (
      <div role="status" className="space-y-4 text-sm">
        <p>If that email has an account, we&apos;ve sent a link to it. The link works once, for 30 minutes.</p>
        <p className="text-muted-foreground">Nothing after a few minutes? Check your spam folder.</p>
        <Link href="/sign-in" className={linkClass}>
          Back to sign in
        </Link>
      </div>
    );
  }
  return (
    <form action={action} onReset={keepRefusedInput(state)} className="space-y-4">
      <p className="text-sm text-muted-foreground">Enter your email and we&apos;ll send you a link to set a new password.</p>
      <div className="space-y-2">
        <Label htmlFor="email">Email</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required />
      </div>
      <FormError>{state?.error}</FormError>
      <Button type="submit" size="lg" className="w-full shadow-glow-pink" disabled={pending}>
        {pending ? "Sending…" : "Send link"}
      </Button>
      <p className="text-center text-sm">
        <Link href="/sign-in" className={linkClass}>
          Back to sign in
        </Link>
      </p>
    </form>
  );
}

export function ResetPasswordForm() {
  const token = useSearchParams().get("token") ?? "";
  const [state, action, pending] = useActionState<ResetFormState, FormData>(resetPassword, undefined);
  if (state?.ok) {
    return (
      <div role="status" className="space-y-4">
        <p className="text-sm">Your password is changed.</p>
        <Link href="/sign-in" className={buttonVariants({ size: "lg", className: "w-full shadow-glow-pink" })}>
          Sign in
        </Link>
      </div>
    );
  }
  if (!token || state?.badLink) {
    return (
      <div role="alert" className="space-y-4">
        <p className="text-sm">This link has expired or was already used.</p>
        <Link href="/forgot-password" className={buttonVariants({ size: "lg", className: "w-full shadow-glow-pink" })}>
          Get a new link
        </Link>
      </div>
    );
  }
  return (
    <form action={action} onReset={keepRefusedInput(state)} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      <div className="space-y-2">
        <Label htmlFor="password">New password</Label>
        <Input id="password" name="password" type="password" autoComplete="new-password" minLength={8} maxLength={128} required aria-describedby="password-hint" />
        <p id="password-hint" className="text-xs text-muted-foreground">
          At least 8 characters.
        </p>
      </div>
      <FormError>{state?.error}</FormError>
      <Button type="submit" size="lg" className="w-full shadow-glow-pink" disabled={pending}>
        {pending ? "Saving…" : "Save password"}
      </Button>
      <p className="text-sm text-muted-foreground">You&apos;ll be signed out on your other devices.</p>
    </form>
  );
}
