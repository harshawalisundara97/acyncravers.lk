"use server";

import { headers } from "next/headers";
import { after } from "next/server";
import { TOO_MANY, clientIp } from "@/lib/rate-limit/rules";
import { takeAttempt } from "@/lib/rate-limit/server";
import { sendPasswordReset, applyPasswordReset } from "./password-reset";
import { forgotPasswordSchema, resetPasswordSchema } from "./schemas";

export type ResetFormState = { ok?: boolean; error?: string; badLink?: boolean } | undefined;

/** Always the same answer, so the form can't be used to find out who has an account. */
export async function requestPasswordReset(_prev: ResetFormState, formData: FormData): Promise<ResetFormState> {
  const parsed = forgotPasswordSchema.safeParse({ email: formData.get("email") });
  if (!parsed.success) return { error: "Enter a valid email address." };
  const { email } = parsed.data;
  const attempt = await takeAttempt([
    ["resetIp", clientIp(await headers())],
    ["resetEmail", email],
  ]);
  if (!attempt.allowed) return { error: TOO_MANY };
  after(() => sendPasswordReset(email));
  return { ok: true };
}

export async function resetPassword(_prev: ResetFormState, formData: FormData): Promise<ResetFormState> {
  const parsed = resetPasswordSchema.safeParse({ token: formData.get("token"), password: formData.get("password") });
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return issue.path[0] === "token" ? { badLink: true } : { error: issue.message };
  }
  return (await applyPasswordReset(parsed.data.token, parsed.data.password)) ? { ok: true } : { badLink: true };
}
