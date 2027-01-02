"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { keepRefusedInput } from "@/components/ui/keep-input";
import { cn } from "@/lib/utils";

type State = { error?: string; ok?: boolean } | undefined;

/**
 * A server-action form with its submit button and result message. The fields are kept as typed when the
 * action refuses them (submitting by event, so React doesn't reset the form) and cleared on success.
 */
export function ActionForm({
  action,
  submit,
  success,
  confirm,
  variant = "default",
  className,
  children,
}: {
  action: (prev: State, formData: FormData) => Promise<State>;
  submit: string;
  success?: string;
  confirm?: string;
  variant?: React.ComponentProps<typeof Button>["variant"];
  className?: string;
  children?: React.ReactNode;
}) {
  const [state, run, pending] = useActionState<State, FormData>(action, undefined);
  return (
    <form
      action={run}
      onSubmit={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
      onReset={keepRefusedInput(state)}
      className={cn("flex flex-col items-start gap-3", className)}
    >
      {children}
      <Button type="submit" variant={variant} disabled={pending}>
        {pending ? "Saving…" : submit}
      </Button>
      {state?.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      {state?.ok && success && (
        <p role="status" className="text-sm text-primary">
          {success}
        </p>
      )}
    </form>
  );
}
