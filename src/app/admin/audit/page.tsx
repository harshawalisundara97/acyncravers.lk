import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AUDIT_ACTIONS, auditLabel, auditTargetHref, parseOption, type AuditAction } from "@/lib/admin/rules";
import { requireRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { formatOrderDate, parsePage } from "@/lib/orders/rules";

export const metadata: Metadata = { title: "Audit log" };

const PAGE_SIZE = 50;
const ACTIONS = Object.keys(AUDIT_ACTIONS) as AuditAction[];

/** Who did what, when — every admin change since T-14. */
export default function AdminAuditPage({ searchParams }: PageProps<"/admin/audit">) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <h1 className="font-heading text-3xl font-bold tracking-tight">Audit log</h1>
      <Suspense fallback={<p className="mt-8 text-muted-foreground">Loading…</p>}>
        <AuditLog searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function AuditLog({ searchParams }: { searchParams: PageProps<"/admin/audit">["searchParams"] }) {
  await requireRole(["ADMIN"], "/admin/audit");
  const params = await searchParams;
  const action = parseOption(params.action, ACTIONS);
  const page = parsePage(params.page);
  const where = action ? { action } : {};
  const [total, entries] = await Promise.all([
    db.adminAuditLog.count({ where }),
    db.adminAuditLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const link = (p: number) => `/admin/audit?${new URLSearchParams({ ...(action ? { action } : {}), page: String(p) })}`;

  return (
    <>
      <form className="mt-6 flex flex-wrap items-center gap-3">
        <label htmlFor="action" className="sr-only">
          Action
        </label>
        <select
          id="action"
          name="action"
          defaultValue={action ?? ""}
          className="h-8 rounded-lg border border-input bg-transparent px-2 text-sm dark:bg-input/30"
        >
          <option value="">All actions</option>
          {ACTIONS.map((a) => (
            <option key={a} value={a}>
              {AUDIT_ACTIONS[a]}
            </option>
          ))}
        </select>
        <button type="submit" className="rounded-lg border border-border px-3 py-1 text-sm hover:bg-muted">
          Filter
        </button>
      </form>
      {entries.length === 0 ? (
        <p className="mt-8 text-muted-foreground">No admin actions recorded yet.</p>
      ) : (
        <ul className="mt-6 divide-y divide-border rounded-xl border border-border">
          {entries.map((e) => {
            const href = auditTargetHref(e.targetType, e.targetId, e.targetType === "Order" ? (e.note ?? undefined) : undefined);
            return (
              <li key={e.id} className="grid gap-1 p-4 text-sm sm:grid-cols-[12rem_1fr]">
                <span className="text-muted-foreground">{formatOrderDate(e.createdAt)}</span>
                <span className="min-w-0 break-words">
                  <span className="font-medium">{auditLabel(e.action)}</span> by {e.actorEmail} ·{" "}
                  {href ? (
                    <Link href={href} className="text-neon-cyan hover:underline">
                      {e.targetType}
                    </Link>
                  ) : (
                    e.targetType
                  )}
                  {e.note && <span className="text-muted-foreground"> — {e.note}</span>}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {pages > 1 && (
        <nav aria-label="Pages" className="mt-6 flex items-center gap-4 text-sm">
          {page > 1 && <Link href={link(page - 1)} className="text-neon-cyan hover:underline">← Previous</Link>}
          <span className="text-muted-foreground">
            Page {page} of {pages}
          </span>
          {page < pages && <Link href={link(page + 1)} className="text-neon-cyan hover:underline">Next →</Link>}
        </nav>
      )}
    </>
  );
}
