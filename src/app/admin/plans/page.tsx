import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PlanForm } from "@/components/subscriptions/plan-form";
import { requireRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";

export const metadata: Metadata = { title: "Subscription plans" };

/** Admin plan CRUD (T-06). Plans with subscriptions can only be deactivated. */
export default function AdminPlansPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-16">
      <Link href="/admin" className="text-sm text-neon-cyan hover:underline">
        ← Admin
      </Link>
      <h1 className="mt-4 font-heading text-3xl font-bold tracking-tight">Subscription plans</h1>
      <Suspense fallback={<p className="mt-8 text-muted-foreground">Loading…</p>}>
        <Plans />
      </Suspense>
    </div>
  );
}

async function Plans() {
  await requireRole(["ADMIN"], "/admin/plans");
  const plans = await db.plan.findMany({
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      name: true,
      slug: true,
      priceCents: true,
      maxProducts: true,
      featuredSlots: true,
      sortOrder: true,
      isActive: true,
      _count: { select: { subscriptions: true } },
    },
  });

  return (
    <>
      <ul className="mt-8 space-y-4">
        {plans.map(({ _count, ...plan }) => (
          <li key={plan.id}>
            <p className="mb-2 text-sm text-muted-foreground">
              {plan.name} · {_count.subscriptions} subscription{_count.subscriptions === 1 ? "" : "s"}
              {!plan.isActive && " · inactive"}
            </p>
            <PlanForm plan={plan} />
          </li>
        ))}
      </ul>
      <h2 className="mt-12 mb-4 font-heading text-xl font-semibold">Add a plan</h2>
      <PlanForm />
    </>
  );
}
