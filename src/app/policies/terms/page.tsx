import type { Metadata } from "next";
import Link from "next/link";
import { PolicyPage, PolicySection, ToConfirm, policyLink } from "@/components/policies/policy-page";

export const metadata: Metadata = {
  title: "Terms",
  description: "The rules for buying and renting on acyncravers.lk.",
  alternates: { canonical: "/policies/terms" },
};

export default function TermsPage() {
  return (
    <PolicyPage path="/policies/terms" title="Terms" intro="The rules for using acyncravers.lk, buying from its shops and renting party gear.">
      <PolicySection title="Who we are">
        <p>
          acyncravers.lk is an online marketplace in Sri Lanka. It is run by <ToConfirm>registered business name, registration number and address</ToConfirm>. You can reach us from the{" "}
          <Link href="/help" className={policyLink}>
            Help page
          </Link>
          .
        </p>
      </PolicySection>
      <PolicySection title="Who sells to you">
        <p>
          Independent shops list, price, pack and deliver the products. When you order, you buy from the shop named on the item, not from acyncravers.lk. If you order from
          several shops, you buy from each of them separately.
        </p>
        <p>
          We check every shop&apos;s application before it opens, take orders on its behalf, and step in when a return is disputed.{" "}
          <ToConfirm>what acyncravers.lk itself is responsible for under Sri Lankan law</ToConfirm>
        </p>
      </PolicySection>
      <PolicySection title="Your account">
        <p>
          You can order as a guest. If you create an account, give correct details and keep your password to yourself. You need an account to rent, to write reviews and to open
          a shop. You must be 18 or older to order, rent or open a shop. If you are younger, ask a parent or guardian to order for you.
        </p>
      </PolicySection>
      <PolicySection title="Orders, prices and payment">
        <ul>
          <li>Prices are in Sri Lankan rupees. You see the full total, with each shop&apos;s delivery fee, before you place the order.</li>
          <li>You pay in cash when the items arrive. Each shop collects only for its own part of the order.</li>
          <li>A shop can cancel its part before it ships, for example if an item is out of stock. You pay nothing for a cancelled part.</li>
          <li>You can cancel a shop&apos;s part yourself until the shop ships it.</li>
          <li>Please order only what you mean to accept. We limit how many guest cash orders one number can have open, to stop fake ones.</li>
        </ul>
        <p>
          More in{" "}
          <Link href="/policies/delivery" className={policyLink}>
            Delivery
          </Link>{" "}
          and{" "}
          <Link href="/policies/returns" className={policyLink}>
            Returns &amp; refunds
          </Link>
          .
        </p>
      </PolicySection>
      <PolicySection title="Coupons">
        <p>A coupon takes money off the items, not off delivery. It can have an end date, a minimum order or a limit on uses.</p>
      </PolicySection>
      <PolicySection title="Rentals">
        <ul>
          <li>You send a request with your dates. The shop replies with a final price and any deposit, and the booking is confirmed only when you accept.</li>
          <li>You can cancel on the booking page until the booking is confirmed. After that, message the shop to cancel.</li>
          <li>You pay the rental and any deposit to the shop. The shop settles the deposit refund with you directly.</li>
          <li>If you cancel a confirmed booking at least 3 days before it starts, you get your full deposit back. If you cancel later, the shop may keep the deposit.</li>
          <li>If the shop cancels a confirmed booking, it pays back everything you paid.</li>
          <li>Look after the gear and return it on time. For each day it is late, the shop may charge the daily price.</li>
          <li>
            If the gear is damaged or lost, you pay the real cost to repair or replace it. The shop must show you proof, such as photos or a bill. It takes the cost from the deposit first and gives back what is left.
          </li>
        </ul>
      </PolicySection>
      <PolicySection title="Events">
        <p>Event listings are for information. We don&apos;t sell tickets. Ticket links go to the organiser&apos;s own site, where the organiser&apos;s rules apply. Check the details with the organiser before you travel.</p>
      </PolicySection>
      <PolicySection title="Reviews">
        <p>Only customers who received a product through their account can review it. Write honestly about the product. We can hide reviews that are abusive, false or reveal private details.</p>
      </PolicySection>
      <PolicySection title="Using the site fairly">
        <p>Don&apos;t place fake orders, try to get into other people&apos;s accounts, copy other people&apos;s content or disturb the site. We can refuse orders or close accounts that do.</p>
      </PolicySection>
      <PolicySection title="The law and changes">
        <p>
          Sri Lankan law applies. Nothing here takes away the rights that consumer law gives you. When we change these terms, the version on this page when you ordered is the one that counts for that
          order. <ToConfirm>limits of liability, and how disputes are settled</ToConfirm>
        </p>
      </PolicySection>
    </PolicyPage>
  );
}
