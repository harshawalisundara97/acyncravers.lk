import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PaymentReview } from "@/components/subscriptions/payment-review";
import { SubscriptionPaymentStatus } from "@/generated/prisma/enums";
import { requireRole } from "@/lib/auth/guards";
import { formatDate, formatDateTime } from "@/lib/dates";
import { db } from "@/lib/db";
import { formatLkr } from "@/lib/subscriptions/rules";
import { slipLink } from "@/lib/subscriptions/server";

export const metadata: Metadata = { title: "Subscription payments" };

const statuses = Object.values(SubscriptionPaymentStatus);

/** Admin queue of bank-slip payments (T-06), filtered by status (default PENDING). */
export default function AdminSubscriptionsPage({ searchParams }: PageProps<"/admin/subscriptions">) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-16">
      <Link href="/admin" className="text-sm text-neon-cyan hover:underline">
        ← Admin
      </Link>
      <h1 className="mt-4 font-heading text-3xl font-bold tracking-tight">Subscription payments</h1>
      <Suspense fallback={<p className="mt-8 text-muted-foreground">Loading…</p>}>
        <Payments searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Payments({ searchParams }: { searchParams: PageProps<"/admin/subscriptions">["searchParams"] }) {
  await requireRole(["ADMIN"], "/admin/subscriptions");
  const raw = (await searchParams).status;
  const status = statuses.find((s) => s === raw) ?? "PENDING";
  const payments = await db.subscriptionPayment.findMany({
    where: { status },
    orderBy: { createdAt: status === "PENDING" ? "asc" : "desc" },
    take: 100,
    include: {
      subscription: {
        select: {
          status: true,
          currentPeriodEnd: true,
          plan: { select: { name: true } },
          vendor: { select: { id: true, shopName: true } },
        },
      },
      verifiedBy: { select: { email: true } },
    },
  });

  return (
    <>
      <nav aria-label="Filter by status" className="mt-6 flex flex-wrap gap-2">
        {statuses.map((s) => (
          <Link
            key={s}
            href={`/admin/subscriptions?status=${s}`}
            aria-current={s === status ? "page" : undefined}
            className={`rounded-full border px-3 py-1 text-sm ${
              s === status ? "border-neon-cyan text-neon-cyan" : "border-border text-muted-foreground hover:text-foreground"
            }`}
          >
            {s.charAt(0) + s.slice(1).toLowerCase()}
          </Link>
        ))}
      </nav>
      <p className="mt-2 text-xs text-muted-foreground">Slips are private — links expire in 5 minutes; reload for fresh ones.</p>
      {payments.length === 0 ? (
        <p className="mt-8 text-muted-foreground">No {status.toLowerCase()} payments.</p>
      ) : (
        <ul className="mt-8 space-y-4">
          {payments.map((p) => {
            const link = slipLink(p.slipUrl);
            const sub = p.subscription;
            return (
              <li key={p.id} className="rounded-xl border border-border bg-card p-4">
                <div className="grid gap-4 md:grid-cols-[12rem_1fr]">
                  {p.payhereRef ? (
                    <span className="text-sm text-muted-foreground">Card payment via PayHere · ref {p.payhereRef}</span>
                  ) : link ? (
                    <a href={link} target="_blank" rel="noreferrer noopener" className="block">
                      {/* eslint-disable-next-line @next/next/no-img-element -- short-lived private link */}
                      <img src={link} alt={`Slip from ${sub.vendor.shopName}`} className="max-h-48 w-full rounded object-contain" />
                      <span className="mt-1 block text-sm text-neon-cyan">Open slip</span>
                    </a>
                  ) : (
                    <span className="text-sm text-muted-foreground">Slip unavailable (uploads not configured).</span>
                  )}
                  <div className="space-y-2 text-sm">
                    <p className="font-heading text-lg font-semibold">
                      <Link href={`/admin/vendors/${sub.vendor.id}`} className="hover:underline">
                        {sub.vendor.shopName}
                      </Link>
                    </p>
                    <p>
                      {sub.plan.name} · {formatLkr(p.amountCents)} · submitted {formatDateTime(p.createdAt)}
                    </p>
                    <p className="text-muted-foreground">
                      Subscription {sub.status.toLowerCase()}
                      {sub.currentPeriodEnd && ` · paid until ${formatDate(sub.currentPeriodEnd)}`}
                    </p>
                    {p.periodEnd && (
                      <p className="text-muted-foreground">
                        Covers {p.periodStart && formatDate(p.periodStart)} – {formatDate(p.periodEnd)}
                      </p>
                    )}
                    {p.rejectionReason && <p className="text-destructive">Rejected: {p.rejectionReason}</p>}
                    {p.verifiedBy && (
                      <p className="text-xs text-muted-foreground">
                        Reviewed by {p.verifiedBy.email} {p.verifiedAt && formatDateTime(p.verifiedAt)}
                      </p>
                    )}
                    {p.status === "PENDING" && <PaymentReview paymentId={p.id} />}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
