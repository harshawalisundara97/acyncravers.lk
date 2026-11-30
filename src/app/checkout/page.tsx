import type { Metadata } from "next";
import { Suspense } from "react";
import { CheckoutForm, type CheckoutDefaults } from "@/components/cart/checkout-form";
import { CartSkeleton } from "@/components/cart/cart-view";
import { getCurrentUser } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { getPayhereConfig } from "@/lib/payhere/config";

export const metadata: Metadata = { title: "Checkout", robots: { index: false } };

export default function CheckoutPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <h1 className="font-heading text-3xl font-bold tracking-tight md:text-4xl">Checkout</h1>
      <div className="mt-8">
        <Suspense fallback={<CartSkeleton />}>
          <Checkout />
        </Suspense>
      </div>
    </div>
  );
}

/** Pre-fills contact + address for signed-in users (default saved address, then profile). */
async function Checkout() {
  const user = await getCurrentUser();
  let defaults: CheckoutDefaults = {};
  if (user) {
    const [profile, address] = await Promise.all([
      db.user.findUnique({ where: { id: user.id }, select: { name: true, email: true, phone: true } }),
      db.address.findFirst({ where: { userId: user.id }, orderBy: [{ isDefault: "desc" }, { updatedAt: "desc" }] }),
    ]);
    defaults = {
      fullName: address?.fullName ?? profile?.name ?? undefined,
      phone: address?.phone ?? profile?.phone ?? undefined,
      email: profile?.email ?? undefined,
      line1: address?.line1,
      line2: address?.line2 ?? undefined,
      city: address?.city,
      district: address?.district,
      postalCode: address?.postalCode ?? undefined,
    };
  }
  // Card option only once PayHere merchant ID/secret are set.
  return <CheckoutForm defaults={defaults} signedIn={user !== null} cardAvailable={getPayhereConfig() !== null} />;
}
