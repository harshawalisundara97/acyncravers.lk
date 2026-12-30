import type { Metadata } from "next";
import Link from "next/link";
import { PolicyPage, PolicySection, policyLink } from "@/components/policies/policy-page";

export const metadata: Metadata = {
  title: "Delivery",
  description: "Delivery fees, tracking and cash on delivery on acyncravers.lk.",
  alternates: { canonical: "/policies/delivery" },
};

export default function DeliveryPage() {
  return (
    <PolicyPage path="/policies/delivery" title="Delivery" intro="Each shop delivers its own items, inside Sri Lanka.">
      <PolicySection title="Fees">
        <ul>
          <li>Each shop sets its own delivery fee. It can depend on your district, and some shops deliver free above a certain amount.</li>
          <li>You see every shop&apos;s fee at checkout before you order.</li>
          <li>If you buy from several shops, you pay each shop&apos;s fee.</li>
        </ul>
      </PolicySection>
      <PolicySection title="When it arrives">
        <p>
          The shop must confirm your order within 1 working day and send it within 3 working days, both counted from when you order. After that, the time depends on the courier and your district. If you order from several shops, the parcels can come on different days.
        </p>
        <p>Need it for an event? Ask the shop before you order.</p>
      </PolicySection>
      <PolicySection title="Follow your order">
        <p>
          <Link href="/orders" className={policyLink}>
            Track your order
          </Link>{" "}
          with its number and your mobile number. When the shop ships, you see the courier and the tracking number if there is one.
        </p>
      </PolicySection>
      <PolicySection title="Paying on delivery">
        <p>Have the exact cash ready if you can. Pay only the amount shown on your order for that shop. Its delivery fee is already included.</p>
      </PolicySection>
      <PolicySection title="If something goes wrong">
        <ul>
          <li>The shop or its courier calls the mobile number on the order. If nobody can be reached, the parcel can go back and the order is cancelled.</li>
          <li>If the parcel looks open or broken, take a photo and tell the shop straight away.</li>
          <li>
            If it doesn&apos;t arrive, message the shop from your order page. If the shop doesn&apos;t answer,{" "}
            <Link href="/help" className={policyLink}>
              contact us
            </Link>
            .
          </li>
        </ul>
      </PolicySection>
      <PolicySection title="Rental gear">
        <p>Agree on delivery or pickup with the shop when you book.</p>
      </PolicySection>
    </PolicyPage>
  );
}
