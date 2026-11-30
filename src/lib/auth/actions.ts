"use server";

import { AuthError } from "next-auth";
import { signIn, signOut } from "@/auth";
import { db } from "@/lib/db";
import { hashPassword } from "./password";
import { safeCallbackUrl } from "./roles";
import { signInSchema, signUpSchema } from "./schemas";

export type AuthFormState = { error?: string } | undefined;

async function passwordSignIn(email: string, password: string, callbackUrl: unknown) {
  try {
    await signIn("credentials", { email, password, redirectTo: safeCallbackUrl(callbackUrl) });
  } catch (error) {
    // signIn throws a redirect on success; only Auth.js errors are handled here.
    if (error instanceof AuthError) {
      return {
        error:
          error.type === "CredentialsSignin" ? "Invalid email or password." : "Could not sign in.",
      };
    }
    throw error;
  }
}

export async function signInWithPassword(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const parsed = signInSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Invalid email or password." };
  return passwordSignIn(parsed.data.email, parsed.data.password, formData.get("callbackUrl"));
}

export async function signUpWithPassword(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const parsed = signUpSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check your details." };

  const { name, email, password } = parsed.data;
  const existing = await db.user.findUnique({ where: { email }, select: { id: true } });
  if (existing) return { error: "An account with this email already exists. Sign in instead." };

  // Role is never taken from input: new accounts are always customers.
  await db.user.create({
    data: { name, email, passwordHash: await hashPassword(password), role: "CUSTOMER" },
  });
  return passwordSignIn(email, password, formData.get("callbackUrl"));
}

export async function signInWithGoogle(formData: FormData) {
  await signIn("google", { redirectTo: safeCallbackUrl(formData.get("callbackUrl")) });
}

export async function signOutAction() {
  await signOut({ redirectTo: "/" });
}
