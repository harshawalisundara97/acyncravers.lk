import type { Metadata } from "next";
import Link from "next/link";
import { PolicyPage, PolicySection, ToConfirm, policyLink } from "@/components/policies/policy-page";

export const metadata: Metadata = {
  title: "Prohibited items",
  description: "What shops can't sell or rent out on acyncravers.lk.",
  alternates: { canonical: "/policies/prohibited-items" },
};

export default function ProhibitedItemsPage() {
  return (
    <PolicyPage path="/policies/prohibited-items" title="Prohibited items" intro="Shops can't sell or rent out these items here, whatever they are called in the listing.">
      <PolicySection title="Never allowed">
        <ul>
          <li>Illegal drugs, and items made for using them</li>
          <li>Alcohol, cigarettes, other tobacco products, vapes and e-liquids</li>
          <li>Medicines, and pills or drinks sold for a &quot;high&quot;</li>
          <li>Guns, knives and other weapons, and copies that look real</li>
          <li>Fireworks, flares, explosives and dangerous gases, nitrous oxide included</li>
          <li>Fake brands, copied designs and unofficial merchandise sold as official</li>
          <li>Stolen goods</li>
          <li>Sexual content or services, and anything that harms children</li>
          <li>Items that promote hatred or violence against a group</li>
          <li>Event tickets. Organisers sell those on their own sites</li>
          <li>Anything else that is against Sri Lankan law</li>
        </ul>
        <p>
          <ToConfirm>the full list against current law and import rules</ToConfirm>
        </p>
      </PolicySection>
      <PolicySection title="Allowed only if safe and legal">
        <ul>
          <li>Lasers, strobes, smoke machines and electrical gear: must be safe for normal use, with instructions and any warning, for example about flashing lights.</li>
          <li>Face paint, glitter and glow liquid: must be made for skin, with the ingredients shown.</li>
          <li>Radios, drones and other items that need approval: only with that approval.</li>
        </ul>
      </PolicySection>
      <PolicySection title="What we do">
        <p>We can hide a listing, or suspend the shop if it is serious or happens again. We may report illegal items to the authorities.</p>
        <p>
          Seen something that shouldn&apos;t be here?{" "}
          <Link href="/help" className={policyLink}>
            Tell us
          </Link>
          .
        </p>
      </PolicySection>
    </PolicyPage>
  );
}
