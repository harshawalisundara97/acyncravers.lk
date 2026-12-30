import Link from "next/link";
import { Suspense } from "react";
import { requireRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { SELLER_TERMS_VERSION } from "@/lib/policies/rules";

/** Server-side guard for every /vendor route (the proxy check is only optimistic). */
export default function VendorLayout({ children }: LayoutProps<"/vendor">) {
  return (
    <Suspense fallback={<p className="px-4 py-16 text-center text-muted-foreground">Loading…</p>}>
      <VendorGate>{children}</VendorGate>
    </Suspense>
  );
}

async function VendorGate({ children }: { children: React.ReactNode }) {
  const user = await requireRole(["VENDOR"], "/vendor");
  const shop = await db.vendor.findUnique({ where: { userId: user.id }, select: { status: true, suspensionReason: true, termsAccepted: { where: { version: SELLER_TERMS_VERSION }, select: { id: true } } } });
  return (
    <>
      {shop?.status === "SUSPENDED" && (
        <div role="status" className="mx-auto mt-8 max-w-5xl px-4">
          <div className="rounded-xl border border-destructive p-4 text-sm">
            <p className="font-heading font-semibold">Your shop is suspended</p>
            {shop.suspensionReason && <p className="mt-1 break-words">Reason: {shop.suspensionReason}</p>}
            <p className="mt-1 text-muted-foreground">
              Customers can&apos;t see your shop or place new orders or bookings. Please still finish open orders, confirmed bookings and returns.{" "}
              <Link href="/help" className="text-neon-cyan hover:underline">
                Think this is a mistake? Contact us
              </Link>
            </p>
          </div>
        </div>
      )}
      {shop && shop.termsAccepted.length === 0 && (
        <div role="status" className="mx-auto mt-8 max-w-5xl px-4">
          <p className="rounded-xl border border-neon-lime p-4 text-sm">
            Please read and accept the current seller terms.{" "}
            <Link href="/vendor/terms" className="text-neon-cyan hover:underline">
              Read and accept →
            </Link>
          </p>
        </div>
      )}
      {children}
    </>
  );
}
