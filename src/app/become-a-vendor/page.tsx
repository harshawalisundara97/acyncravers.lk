import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { VendorApplicationForm } from "@/components/vendors/vendor-application-form";
import { getCurrentUser } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { requestNow } from "@/lib/storefront/queries";
import { liveSubscriptionWhere } from "@/lib/subscriptions/rules";
import { openVendorDashboard } from "@/lib/vendors/actions";

export const metadata: Metadata = { title: "Sell with us" };

/** Vendor application + status (T-05). Outside /vendor, which is VENDOR-only. */
export default function BecomeAVendorPage() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-16">
      <h1 className="font-heading text-3xl font-bold tracking-tight">Sell with us</h1>
      <p className="mt-3 text-muted-foreground">
        Open a shop for party and event gear. Apply below — our team reviews every application.
      </p>
      <Suspense fallback={<p className="mt-8 text-muted-foreground">Loading…</p>}>
        <ApplicationStatus />
      </Suspense>
    </div>
  );
}

function Notice({ tone, title, children }: { tone: "info" | "ok" | "warn"; title: string; children?: React.ReactNode }) {
  const border = { info: "border-neon-cyan/50", ok: "border-primary/60", warn: "border-destructive/60" }[tone];
  return (
    <div role="status" className={`mt-8 rounded-xl border ${border} bg-card p-6`}>
      <h2 className="font-heading text-lg font-semibold">{title}</h2>
      {children && <div className="mt-2 space-y-4 text-sm text-muted-foreground">{children}</div>}
    </div>
  );
}

async function ApplicationStatus() {
  const user = await getCurrentUser();
  if (!user) {
    return (
      <Notice tone="info" title="Sign in to apply">
        <p>You need an account to apply as a vendor.</p>
        <Link href="/sign-in?callbackUrl=%2Fbecome-a-vendor" className="text-neon-cyan hover:underline">
          Sign in or create an account
        </Link>
      </Notice>
    );
  }
  if (user.role === "ADMIN") return <Notice tone="info" title="Admin accounts cannot apply as vendors." />;

  const vendor = await db.vendor.findUnique({ where: { userId: user.id }, include: { user: { select: { phone: true } } } });
  if (!vendor) {
    return (
      <div className="mt-10">
        <VendorApplicationForm />
      </div>
    );
  }

  switch (vendor.status) {
    case "PENDING":
      return (
        <Notice tone="info" title="Application under review">
          <p>
            Thanks — we received the application for <strong className="text-foreground">{vendor.shopName}</strong>.
            We&apos;ll let you know once it is reviewed.
          </p>
        </Notice>
      );
    case "APPROVED": {
      const hasPlan = (await db.subscription.count({ where: { vendorId: vendor.id, ...liveSubscriptionWhere(await requestNow()) } })) > 0;
      return (
        <Notice tone="ok" title="You're approved!">
          <p>
            <strong className="text-foreground">{vendor.shopName}</strong>{" "}
            {hasPlan ? "has an active plan. Manage your products and orders in your shop." : "is ready. Next, choose a plan to start selling."}
          </p>
          <form action={openVendorDashboard}>
            <Button type="submit" className="shadow-glow-pink">
              Go to my shop
            </Button>
          </form>
        </Notice>
      );
    }
    case "SUSPENDED":
      return (
        <Notice tone="warn" title="Your shop is suspended">
          {vendor.suspensionReason && <p>Reason: {vendor.suspensionReason}</p>}
          <form action={openVendorDashboard}>
            <Button type="submit">Go to my shop</Button>
          </form>
        </Notice>
      );
    case "REJECTED":
      return (
        <>
          <Notice tone="warn" title="Application not approved">
            <p>Reason: {vendor.rejectionReason ?? "No reason given."}</p>
            <p>Update your details, upload your documents again and re-submit.</p>
          </Notice>
          <div className="mt-10">
            <VendorApplicationForm
              defaults={{
                shopName: vendor.shopName,
                description: vendor.description ?? undefined,
                phone: vendor.user.phone ?? undefined,
                nicNumber: vendor.nicNumber ?? undefined,
                brNumber: vendor.brNumber ?? undefined,
                bankName: vendor.bankName ?? undefined,
                bankBranch: vendor.bankBranch ?? undefined,
                bankAccountName: vendor.bankAccountName ?? undefined,
                bankAccountNumber: vendor.bankAccountNumber ?? undefined,
              }}
            />
          </div>
        </>
      );
  }
}
