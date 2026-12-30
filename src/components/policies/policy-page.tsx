import Link from "next/link";
import { POLICIES, POLICIES_ARE_DRAFT } from "@/lib/policies/rules";

export const policyLink = "text-neon-cyan hover:underline";

/** Something only the owner or their lawyer can decide. None may be left once the policies stop being a draft. */
export function ToConfirm({ children }: { children: React.ReactNode }) {
  return <mark className="rounded border border-dashed border-neon-lime bg-transparent px-1 text-neon-lime">[To confirm: {children}]</mark>;
}

export function DraftNotice() {
  if (!POLICIES_ARE_DRAFT) return null;
  return (
    <p role="note" className="mt-4 rounded-xl border border-neon-lime p-4 text-sm">
      <strong>Draft.</strong> This text is not final and has not been checked by a lawyer yet.
    </p>
  );
}

export function PolicySection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="font-heading text-xl font-semibold">{title}</h2>
      <div className="mt-2 space-y-3 text-muted-foreground [&_li]:pl-1 [&_strong]:font-medium [&_strong]:text-foreground [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5">
        {children}
      </div>
    </section>
  );
}

export function PolicyPage({ path, title, intro, children }: { path: (typeof POLICIES)[number]["href"]; title: string; intro: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-2xl px-4 py-16">
      <h1 className="font-heading text-3xl font-bold tracking-tight">{title}</h1>
      <p className="mt-3 text-muted-foreground">{intro}</p>
      <DraftNotice />
      <div className="mt-10 space-y-8 break-words">{children}</div>
      <nav aria-label="Policies" className="mt-12 border-t border-border pt-6">
        <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          {POLICIES.filter((p) => p.href !== path).map((p) => (
            <li key={p.href}>
              <Link href={p.href} className={policyLink}>
                {p.label}
              </Link>
            </li>
          ))}
          <li>
            <Link href="/help" className={policyLink}>
              Help
            </Link>
          </li>
        </ul>
      </nav>
    </div>
  );
}
