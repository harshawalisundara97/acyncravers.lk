import Link from "next/link";

/** Policy link inside a form: opens a new tab so nothing typed is lost. */
export function PolicyLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} target="_blank" className="text-neon-cyan hover:underline">
      {children}
      <span className="sr-only"> (opens in a new tab)</span>
    </Link>
  );
}

/** Line under a customer form's button. */
export function AgreeLine({ action, returns = false }: { action: string; returns?: boolean }) {
  return (
    <p className="text-xs text-muted-foreground">
      By {action} you agree to our <PolicyLink href="/policies/terms">Terms</PolicyLink>. See also{" "}
      {returns && (
        <>
          <PolicyLink href="/policies/returns">Returns &amp; refunds</PolicyLink> and{" "}
        </>
      )}
      <PolicyLink href="/policies/privacy">Privacy</PolicyLink>.
    </p>
  );
}
