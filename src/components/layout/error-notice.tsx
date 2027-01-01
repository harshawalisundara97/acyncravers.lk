/* eslint-disable @next/next/no-html-link-for-pages -- plain links on purpose: a full page load also recovers when the app itself is broken */
import { Button, buttonVariants } from "@/components/ui/button";

/** What `error.tsx` and `global-error.tsx` show. The code matches the error in the server log. */
export function ErrorNotice({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = error instanceof Error && "digest" in error && typeof error.digest === "string" ? error.digest : null;
  return (
    <div role="alert" className="mx-auto max-w-xl px-4 py-24 text-center">
      <h1 className="font-heading text-3xl font-bold tracking-tight">Something went wrong</h1>
      <p className="mt-4 text-muted-foreground">
        This page could not be shown. Try again. If you were placing an order, check your orders first, so you don&apos;t order twice.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Button type="button" size="lg" onClick={() => retry()}>
          Try again
        </Button>
        <a href="/orders" className={buttonVariants({ variant: "outline", size: "lg" })}>
          Check my orders
        </a>
        <a href="/" className={buttonVariants({ variant: "outline", size: "lg" })}>
          Go to the home page
        </a>
      </div>
      {digest && <p className="mt-8 text-xs text-muted-foreground">Error code: {digest}</p>}
    </div>
  );
}
