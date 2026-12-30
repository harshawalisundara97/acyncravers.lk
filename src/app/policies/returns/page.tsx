import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { PolicyPage, PolicySection, policyLink } from "@/components/policies/policy-page";
import { getPlatformSettings } from "@/lib/finance/server";

export const metadata: Metadata = {
  title: "Returns & refunds",
  description: "How to return something you bought on acyncravers.lk and get your money back.",
  alternates: { canonical: "/policies/returns" },
};

/** The window admins set at /admin/finance, read on each visit so this page never disagrees with the site. */
async function ReturnWindow() {
  await connection();
  const { returnWindowDays: days } = await getPlatformSettings();
  return (
    <p>
      You can ask for a return within{" "}
      <strong data-testid="return-window">
        {days} {days === 1 ? "day" : "days"}
      </strong>{" "}
      after delivery. Your order page shows the exact last day.
    </p>
  );
}

export default function ReturnsPage() {
  return (
    <PolicyPage path="/policies/returns" title="Returns & refunds" intro="What to do if something is wrong with your order.">
      <PolicySection title="How long you have">
        <Suspense fallback={<p>Your order page shows the last day to ask for a return.</p>}>
          <ReturnWindow />
        </Suspense>
      </PolicySection>
      <PolicySection title="When you can ask">
        <ul>
          <li>It arrived damaged or faulty.</li>
          <li>You got the wrong item, size or colour.</li>
          <li>It isn&apos;t as described.</li>
          <li>Something is missing from the parcel.</li>
          <li>You changed your mind. The shop decides whether to accept this.</li>
        </ul>
      </PolicySection>
      <PolicySection title="How it works">
        <ol className="list-decimal space-y-2 pl-5">
          <li>
            Open{" "}
            <Link href="/orders" className={policyLink}>
              your order
            </Link>
            , choose the return or refund link for that shop, pick the items and tell us what happened.
          </li>
          <li>The shop answers within 2 working days. If it says yes, it gives the amount it will refund.</li>
          <li>If it says yes, you send the items back. For missing items there is nothing to send.</li>
          <li>The shop refunds you within 5 working days after it gets the items. For missing items, that is 5 working days after it says yes.</li>
          <li>If the shop says no, you can ask acyncravers.lk to review the decision.</li>
        </ol>
        <p>
          If the shop is late,{" "}
          <Link href="/help" className={policyLink}>
            contact us
          </Link>
          .
        </p>
      </PolicySection>
      <PolicySection title="Who pays to send items back">
        <ul>
          <li>The shop pays if the item is damaged, faulty, wrong or not as described.</li>
          <li>You pay if you changed your mind.</li>
        </ul>
      </PolicySection>
      <PolicySection title="How much you get back">
        <ul>
          <li>The price you paid for the items, after any coupon.</li>
          <li>The delivery fee too, if you return everything from that shop because of the shop&apos;s mistake.</li>
        </ul>
        <p>If the shop agrees to less than you asked for, it must tell you why. Refunds are paid in cash or by bank transfer, usually by the shop.</p>
      </PolicySection>
      <PolicySection title="Cancelling before delivery">
        <p>You can cancel on your order page until the shop ships. Nothing was paid yet, so there is nothing to refund.</p>
      </PolicySection>
      <PolicySection title="Rentals">
        <p>Rentals are not returned this way. Tell the shop straight away if the gear is faulty or missing something. The shop settles your deposit with you directly.</p>
      </PolicySection>
      <PolicySection title="Your legal rights">
        <p>This page adds to the rights Sri Lankan consumer law gives you. It doesn&apos;t replace them, or any warranty that comes with the item.</p>
      </PolicySection>
    </PolicyPage>
  );
}
