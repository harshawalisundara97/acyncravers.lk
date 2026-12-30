import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AcceptTermsField } from "@/components/policies/accept-terms-field";
import { DraftNotice } from "@/components/policies/policy-page";
import { SellerTerms } from "@/components/policies/seller-terms";
import { ActionForm } from "@/components/ui/action-form";
import { requireRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { formatOrderDate } from "@/lib/orders/rules";
import { SELLER_TERMS_VERSION } from "@/lib/policies/rules";
import { acceptSellerTerms } from "@/lib/vendors/actions";

export const metadata: Metadata = { title: "Accept the seller terms" };

export default function VendorTermsPage() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-16">
      <Link href="/vendor" className="text-sm text-neon-cyan hover:underline">
        ← Dashboard
      </Link>
      <h1 className="mt-4 font-heading text-3xl font-bold tracking-tight">Seller terms</h1>
      <p className="mt-2 text-muted-foreground">Version: {SELLER_TERMS_VERSION}</p>
      <DraftNotice />
      <div className="mt-10 space-y-8 break-words">
        <SellerTerms />
      </div>
      <div className="mt-10 rounded-xl border border-border bg-card p-6">
        <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
          <Acceptance />
        </Suspense>
      </div>
    </div>
  );
}

async function Acceptance() {
  const user = await requireRole(["VENDOR"], "/vendor/terms");
  const accepted = await db.sellerTermsAcceptance.findFirst({
    where: { version: SELLER_TERMS_VERSION, vendor: { userId: user.id } },
    select: { acceptedAt: true },
  });
  if (accepted) return <p role="status">You accepted this version on {formatOrderDate(accepted.acceptedAt)}.</p>;
  return (
    <ActionForm action={acceptSellerTerms} submit="Accept" className="gap-4">
      <AcceptTermsField />
    </ActionForm>
  );
}
