import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BankSlipForm } from "@/components/subscriptions/bank-slip-form";
import { CancelAutoRenewButton } from "@/components/subscriptions/cancel-auto-renew-button";
import { PayhereCheckoutForm } from "@/components/subscriptions/payhere-checkout-form";
import { getCardCheckoutConfig } from "@/lib/payhere/config";
import { isAutoRenewing } from "@/lib/subscriptions/payhere";
import { requireRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { formatLkr, GRACE_DAYS, graceEnd, isSubscriptionLive } from "@/lib/subscriptions/rules";
import { platformBankDetails } from "@/lib/subscriptions/server";

export const metadata: Metadata = { title: "Subscription" };

/** Vendor plan: PayHere card auto-renew (T-07) or bank-slip payments (T-06). */
export default function VendorSubscriptionPage({ searchParams }: PageProps<"/vendor/subscription">) {
  return (
    <div className="mx-auto max-w-4xl px-4 py-16">
      <Link href="/vendor" className="text-sm text-neon-cyan hover:underline">
        ← Dashboard
      </Link>
      <h1 className="mt-4 font-heading text-3xl font-bold tracking-tight">Subscription</h1>
      <Suspense fallback={<p className="mt-8 text-muted-foreground">Loading…</p>}>
        <Subscription searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const paymentTone = {
  PENDING: "text-neon-cyan",
  VERIFIED: "text-primary",
  REJECTED: "text-destructive",
} as const;

async function Subscription({ searchParams }: { searchParams: PageProps<"/vendor/subscription">["searchParams"] }) {
  const user = await requireRole(["VENDOR"], "/vendor/subscription");
  const returned = (await searchParams).payhere;
  const vendor = await db.vendor.findUnique({
    where: { userId: user.id },
    select: { id: true, status: true, user: { select: { phone: true } } },
  });
  // A suspended shop can't pay, but it can still see its plan and stop a card that renews every month.
  const suspended = vendor?.status === "SUSPENDED";
  if (!vendor || (vendor.status !== "APPROVED" && !suspended)) {
    return (
      <p className="mt-8 text-muted-foreground">Your vendor account is not approved, so you can&apos;t subscribe.</p>
    );
  }

  const now = new Date();
  const [latest, plans, payments] = await Promise.all([
    db.subscription.findFirst({
      where: { vendorId: vendor.id },
      orderBy: { createdAt: "desc" },
      include: { plan: true },
    }),
    db.plan.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
    }),
    db.subscriptionPayment.findMany({
      where: { subscription: { vendorId: vendor.id } },
      orderBy: { createdAt: "desc" },
      take: 20,
      include: {
        subscription: { select: { plan: { select: { name: true } } } },
      },
    }),
  ]);
  const live = latest && isSubscriptionLive(latest, now) ? latest : null;
  const hasPending = payments.some((p) => p.status === "PENDING");
  const bank = platformBankDetails();
  const inGrace = live?.currentPeriodEnd && live.currentPeriodEnd <= now;
  const autoRenew = live ? isAutoRenewing(live) : false;
  const cardPayments = getCardCheckoutConfig() !== null;
  const planOptions = plans.map((p) => ({
    id: p.id,
    name: p.name,
    price: formatLkr(p.priceCents),
    maxProducts: p.maxProducts,
    featuredSlots: p.featuredSlots,
  }));

  return (
    <>
      {returned === "return" && (
        <p role="status" className="mt-6 rounded-lg border border-neon-cyan p-3 text-sm text-neon-cyan">
          Thanks — PayHere is confirming your payment. Your plan activates as soon as it does; reload in a minute.
        </p>
      )}
      {returned === "cancelled" && (
        <p role="status" className="mt-6 rounded-lg border border-border p-3 text-sm text-muted-foreground">
          Card payment cancelled — nothing was charged.
        </p>
      )}
      <section className="mt-8 rounded-xl border border-border bg-card p-6" role="status">
        {live?.currentPeriodEnd ? (
          <>
            <h2 className="font-heading text-lg font-semibold">
              {live.plan.name} plan — {inGrace ? "payment overdue" : "active"}
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {inGrace
                ? `Your period ended ${live.currentPeriodEnd.toLocaleDateString("en-LK")}. Your shop is hidden after ${graceEnd(
                    live.currentPeriodEnd,
                  ).toLocaleDateString("en-LK")} unless you renew.`
                : `Paid until ${live.currentPeriodEnd.toLocaleDateString("en-LK")}. Up to ${live.plan.maxProducts} products.`}
            </p>
            <p className="mt-2 text-sm">
              {autoRenew
                ? "Auto-renew by card is on — PayHere charges your card each month."
                : live.method === "PAYHERE"
                  ? "Auto-renew is off — renew before the period ends to keep your shop public."
                  : "Paid by bank transfer."}
            </p>
            {autoRenew && <CancelAutoRenewButton paidUntil={live.currentPeriodEnd.toLocaleDateString("en-LK")} />}
          </>
        ) : (
          <>
            <h2 className="font-heading text-lg font-semibold">No active plan</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Your shop and products are hidden until a plan is paid. Shops stay visible for {GRACE_DAYS} days after a
              period ends.
            </p>
          </>
        )}
      </section>

      {!suspended && cardPayments && !autoRenew && !hasPending && plans.length > 0 && (
        <section className="mt-10">
          <h2 className="font-heading text-xl font-semibold">{live ? "Renew by card" : "Pay by card"}</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Secure card payment through PayHere, renewed monthly until you turn it off.
          </p>
          <div className="mt-6">
            <PayhereCheckoutForm
              plans={planOptions}
              defaultPlanId={latest?.planId}
              lockedPlanId={live?.planId}
              defaultPhone={vendor.user.phone ?? undefined}
            />
          </div>
        </section>
      )}

      {!suspended && !autoRenew && (
        <section className="mt-10">
          <h2 className="font-heading text-xl font-semibold">
            {live ? "Renew by bank transfer" : cardPayments ? "Or pay by bank transfer" : "Choose a plan"}
          </h2>
          <div className="mt-2 text-sm text-muted-foreground">
            <p>Transfer the plan price to the account below, then upload the slip. Slips are private to our admins.</p>
            {bank.length > 0 ? (
              <ul className="mt-2 rounded-lg border border-border p-3 text-foreground">
                {bank.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            ) : (
              <p className="mt-2">
                <Link href="/help" className="text-neon-cyan hover:underline">
                  Contact us
                </Link>{" "}
                for our bank details.
              </p>
            )}
          </div>
          <div className="mt-6">
            {hasPending ? (
              <p className="text-sm text-neon-cyan">
                A slip is waiting for review — you can submit another once it&apos;s checked.
              </p>
            ) : plans.length === 0 ? (
              <p className="text-sm text-muted-foreground">No plans available right now.</p>
            ) : (
              <BankSlipForm plans={planOptions} defaultPlanId={latest?.planId} lockedPlanId={live?.planId} />
            )}
          </div>
        </section>
      )}

      {payments.length > 0 && (
        <section className="mt-12">
          <h2 className="font-heading text-xl font-semibold">Payments</h2>
          <ul className="mt-4 divide-y divide-border rounded-xl border border-border">
            {payments.map((p) => (
              <li key={p.id} className="flex flex-col gap-1 p-4 text-sm sm:flex-row sm:justify-between">
                <span>
                  {p.subscription.plan.name} · {formatLkr(p.amountCents)} · {p.createdAt.toLocaleDateString("en-LK")}
                  {p.payhereRef && (
                    <span className="block text-muted-foreground">Card · PayHere ref {p.payhereRef}</span>
                  )}
                  {p.rejectionReason && <span className="block text-destructive">Reason: {p.rejectionReason}</span>}
                </span>
                <span className={paymentTone[p.status]}>
                  {p.status.charAt(0) + p.status.slice(1).toLowerCase()}
                  {p.periodEnd && ` · until ${p.periodEnd.toLocaleDateString("en-LK")}`}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
