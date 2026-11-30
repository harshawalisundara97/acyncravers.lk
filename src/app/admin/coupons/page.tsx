import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CouponForm } from "@/components/coupons/coupon-form";
import { CouponList } from "@/components/coupons/coupon-list";
import { requireRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";

export const metadata: Metadata = { title: "Coupons" };

/** Admin coupons (T-18): create platform-wide codes; see and switch off any coupon, shops' included. */
export default function AdminCouponsPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-16">
      <Link href="/admin" className="text-sm text-neon-cyan hover:underline">
        ← Admin
      </Link>
      <h1 className="mt-4 font-heading text-3xl font-bold tracking-tight">Coupons</h1>
      <Suspense fallback={<p className="mt-8 text-muted-foreground">Loading…</p>}>
        <Coupons />
      </Suspense>
    </div>
  );
}

async function Coupons() {
  await requireRole(["ADMIN"], "/admin/coupons");
  const rows = await db.coupon.findMany({
    orderBy: { createdAt: "desc" },
    take: 200,
    include: { vendor: { select: { shopName: true } } },
  });
  const coupons = rows.map(({ vendor, ...c }) => ({ ...c, shopName: vendor?.shopName ?? null }));

  return (
    <>
      <h2 className="mt-8 mb-4 font-heading text-xl font-semibold">New platform coupon</h2>
      <CouponForm scope="admin" />
      <h2 className="mt-12 mb-4 font-heading text-xl font-semibold">All coupons</h2>
      <CouponList coupons={coupons} scope="admin" now={new Date()} />
    </>
  );
}
