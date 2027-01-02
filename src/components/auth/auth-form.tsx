"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { AgreeLine } from "@/components/policies/policy-links";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { keepRefusedInput } from "@/components/ui/keep-input";
import { Label } from "@/components/ui/label";
import {
  signInWithGoogle,
  signInWithPassword,
  signUpWithPassword,
  type AuthFormState,
} from "@/lib/auth/actions";

type Mode = "sign-in" | "sign-up";

export function AuthForm({ mode, googleEnabled }: { mode: Mode; googleEnabled: boolean }) {
  const callbackUrl = useSearchParams().get("callbackUrl") ?? "/";
  const action = mode === "sign-in" ? signInWithPassword : signUpWithPassword;
  const [state, formAction, pending] = useActionState<AuthFormState, FormData>(action, undefined);
  const otherHref = `/${mode === "sign-in" ? "sign-up" : "sign-in"}${
    callbackUrl !== "/" ? `?callbackUrl=${encodeURIComponent(callbackUrl)}` : ""
  }`;

  return (
    <div className="space-y-6">
      <form action={formAction} onReset={keepRefusedInput(state)} className="space-y-4">
        <input type="hidden" name="callbackUrl" value={callbackUrl} />
        {mode === "sign-up" && (
          <div className="space-y-2">
            <Label htmlFor="name">Name</Label>
            <Input id="name" name="name" autoComplete="name" required />
          </div>
        )}
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input id="email" name="email" type="email" autoComplete="email" required />
        </div>
        <div className="space-y-2">
          <Label htmlFor="password">Password</Label>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete={mode === "sign-in" ? "current-password" : "new-password"}
            minLength={mode === "sign-up" ? 8 : undefined}
            required
          />
          {mode === "sign-in" && (
            <p className="text-right text-sm">
              <Link href="/forgot-password" className="text-neon-cyan hover:underline">
                Forgot password?
              </Link>
            </p>
          )}
        </div>
        {state?.error && (
          <p role="alert" className="text-sm text-destructive">
            {state.error}
          </p>
        )}
        <Button type="submit" size="lg" className="w-full shadow-glow-pink" disabled={pending}>
          {mode === "sign-in" ? "Sign in" : "Create account"}
        </Button>
      </form>

      {googleEnabled && (
        <form action={signInWithGoogle}>
          <input type="hidden" name="callbackUrl" value={callbackUrl} />
          <Button type="submit" size="lg" variant="outline" className="w-full">
            Continue with Google
          </Button>
        </form>
      )}

      {mode === "sign-up" && <AgreeLine action="creating an account" />}

      <p className="text-center text-sm text-muted-foreground">
        {mode === "sign-in" ? "New here? " : "Already have an account? "}
        <Link href={otherHref} className="text-neon-cyan hover:underline">
          {mode === "sign-in" ? "Create an account" : "Sign in"}
        </Link>
      </p>
    </div>
  );
}
