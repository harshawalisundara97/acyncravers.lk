import type { Metadata } from "next";
import Link from "next/link";
import { ContactButtons } from "@/components/vendors/contact-buttons";
import { helpContact } from "@/lib/vendors/contact";

export const metadata: Metadata = {
  title: "Help",
  description: "Get help with an order, a booking or your shop on acyncravers.lk.",
  alternates: { canonical: "/help" },
};

const link = "text-neon-cyan hover:underline";

/** How to reach a shop and acyncravers.lk; linked from the footer of every page (MP-02). */
export default function HelpPage() {
  const { phone, email } = helpContact();
  return (
    <div className="mx-auto max-w-2xl px-4 py-16">
      <h1 className="font-heading text-3xl font-bold tracking-tight">Help</h1>

      <section className="mt-8">
        <h2 className="font-heading text-xl font-semibold">About an order or booking</h2>
        <p className="mt-2 text-muted-foreground">
          Ask the shop first: it packs and delivers your items. Open{" "}
          <Link href="/orders" className={link}>
            your order
          </Link>{" "}
          or{" "}
          <Link href="/bookings" className={link}>
            your booking
          </Link>{" "}
          to message the shop. You can also cancel an order there before it ships, or ask for a return after delivery.
        </p>
      </section>

      <section className="mt-8 rounded-xl border border-border bg-card p-6">
        <h2 className="font-heading text-xl font-semibold">Contact acyncravers.lk</h2>
        <p className="mt-2 mb-4 text-muted-foreground">
          If the shop doesn&apos;t answer, or you need help with your account or your own shop, tell us. Include your order number if you have one.
        </p>
        {phone && <ContactButtons phone={phone} name="acyncravers.lk" message="Hi acyncravers.lk, I need help with: " />}
        {email && (
          <p className="mt-4 break-words">
            Email:{" "}
            <a href={`mailto:${email}`} className={link}>
              {email}
            </a>
          </p>
        )}
        {!phone && !email && <p>Our contact details will be added here soon.</p>}
      </section>
    </div>
  );
}
