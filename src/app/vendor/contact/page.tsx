import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { TextField } from "@/components/finance/field";
import { ActionForm } from "@/components/ui/action-form";
import { requireRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { saveContactPhone } from "@/lib/vendors/actions";
import { formatMobile } from "@/lib/vendors/contact";

export const metadata: Metadata = { title: "Contact number" };

export default function VendorContactPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-16">
      <Link href="/vendor" className="text-sm text-neon-cyan hover:underline">
        ← Dashboard
      </Link>
      <h1 className="mt-4 font-heading text-3xl font-bold tracking-tight">Contact number</h1>
      <p className="mt-2 text-muted-foreground">
        Customers use this number to WhatsApp or call you about an order, a booking or your shop.
      </p>
      <Suspense fallback={<p className="mt-8 text-muted-foreground">Loading…</p>}>
        <ContactForm />
      </Suspense>
    </div>
  );
}

async function ContactForm() {
  const user = await requireRole(["VENDOR"], "/vendor/contact");
  const vendor = await db.vendor.findUnique({ where: { userId: user.id }, select: { contactPhone: true } });
  if (!vendor) return <p className="mt-8 text-muted-foreground">No shop found for your account.</p>;
  return (
    <ActionForm action={saveContactPhone} submit="Save number" success="Saved." className="mt-8 max-w-md gap-4">
      <TextField
        id="contactPhone"
        name="contactPhone"
        type="tel"
        autoComplete="off"
        label="Business mobile number"
        placeholder="077 123 4567"
        maxLength={20}
        defaultValue={vendor.contactPhone ? formatMobile(vendor.contactPhone) : ""}
        hint="Anyone can see this number on your shop page. Use a number with WhatsApp. Leave it empty to remove it."
      />
      <p className="text-sm text-muted-foreground">The mobile number on your account stays private and isn&apos;t shown to customers.</p>
    </ActionForm>
  );
}
