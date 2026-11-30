import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CouponForm } from "@/components/coupons/coupon-form";
import { CouponList } from "@/components/coupons/coupon-list";
import { requireRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";

export const metadata: Metadata = { title: "Coupons" };

/** Vendor coupons (T-18): codes that discount only this shop's part of an order. */
export default function VendorCouponsPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-16">
      <Link href="/vendor" className="text-sm text-neon-cyan hover:underline">
        ← Dashboard
      </Link>
      <h1 className="mt-4 font-heading text-3xl font-bold tracking-tight">Coupons</h1>
      <Suspense fallback={<p className="mt-8 text-muted-foreground">Loading…</p>}>
        <Coupons />
      </Suspense>
    </div>
  );
}

async function Coupons() {
  const user = await requireRole(["VENDOR"], "/vendor/coupons");
  const vendor = await db.vendor.findUnique({ where: { userId: user.id }, select: { id: true, status: true } });
  if (vendor?.status !== "APPROVED") {
    return <p className="mt-8 text-muted-foreground">Coupons are available once your shop is approved.</p>;
  }
  const coupons = await db.coupon.findMany({
    where: { vendorId: vendor.id },
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  return (
    <>
      <h2 className="mt-8 mb-4 font-heading text-xl font-semibold">New coupon</h2>
      <CouponForm scope="vendor" />
      <h2 className="mt-12 mb-4 font-heading text-xl font-semibold">Your coupons</h2>
      <CouponList coupons={coupons} scope="vendor" now={new Date()} />
    </>
  );
}
