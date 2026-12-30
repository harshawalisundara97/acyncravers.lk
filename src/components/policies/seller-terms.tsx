import Link from "next/link";
import { PolicySection, policyLink } from "./policy-page";

/**
 * The text shops accept, shown at /policies/seller-terms and /vendor/terms. If you change what it means, also change
 * `SELLER_TERMS_VERSION`, so every shop is asked again. Git keeps the text of each version.
 */
export function SellerTerms() {
  return (
    <>
      <PolicySection title="Opening and keeping a shop">
        <ul>
          <li>You must be 18 or older.</li>
          <li>Give true details about yourself, your business and your bank account, and keep them up to date.</li>
          <li>We check every application and can say no. We tell you the reason.</li>
          <li>You need a paid plan for customers to see your shop. The price and product limit are shown when you choose the plan.</li>
        </ul>
      </PolicySection>
      <PolicySection title="You are the seller">
        <ul>
          <li>The sale or rental is between you and the customer. You are responsible for your products, prices, taxes and any licence you need.</li>
          <li>Describe items honestly. Use only photos, names and logos you have the right to use.</li>
          <li>
            Don&apos;t list anything on the{" "}
            <Link href="/policies/prohibited-items" className={policyLink}>
              Prohibited items
            </Link>{" "}
            list.
          </li>
        </ul>
      </PolicySection>
      <PolicySection title="Orders and delivery">
        <ul>
          <li>Set your delivery fee and keep your stock correct.</li>
          <li>Pack well, deliver to the customer, and add the courier and tracking number.</li>
          <li>Collect only the amount shown on the order. Record the cash and the delivery truthfully.</li>
          <li>Confirm or cancel each order within 1 working day, and send it within 3 working days. Both are counted from when the customer orders.</li>
        </ul>
      </PolicySection>
      <PolicySection title="Commission and money">
        <ul>
          <li>You pay commission on the items sold, after any coupon, when an order is delivered. You pay none on delivery fees or cancelled orders.</li>
          <li>The commission is 5% at launch. Your current rate is on your Money page. Each order keeps the rate it was placed with, so a change affects new orders only.</li>
          <li>When a customer gets a refund, we give back the commission for the refunded part.</li>
          <li>You pay for the coupons you create. acyncravers.lk pays for the coupons it creates.</li>
          <li>Usually you or your courier collect the cash, and you pay us the commission. If we collected the cash, we pay you the rest.</li>
          <li>
            We settle once a month. Your Money page shows every amount. Pay what you owe at the end of a month by the 7th of the next month. If we owe you, we pay you by the same date.
          </li>
          <li>If you haven&apos;t paid 14 days after that date, and we have reminded you, we may suspend your shop until you pay.</li>
          <li>We tell you at least 30 days before we raise your commission.</li>
        </ul>
      </PolicySection>
      <PolicySection title="Returns and refunds">
        <ul>
          <li>
            Follow the{" "}
            <Link href="/policies/returns" className={policyLink}>
              Returns &amp; refunds
            </Link>{" "}
            page. Answer every request within 2 working days. Pay approved refunds yourself, within 5 working days after you get the items back, unless we agree otherwise.
          </li>
          <li>You pay for sending items back if they were damaged, faulty, wrong or not as described. The customer pays if they changed their mind.</li>
          <li>If a customer asks us to review a refusal, our decision counts on the site.</li>
        </ul>
      </PolicySection>
      <PolicySection title="Rentals">
        <ul>
          <li>Quote the full price and deposit before the customer accepts, hand over safe and working gear, and return the deposit when the gear comes back in order.</li>
          <li>If the customer cancels a confirmed booking at least 3 days before it starts, give back the full deposit. If they cancel later, you may keep it. If you cancel, pay back everything.</li>
          <li>For late gear, charge at most the daily price for each extra day. For damaged or lost gear, charge only the real repair or replacement cost, and show the customer proof.</li>
        </ul>
      </PolicySection>
      <PolicySection title="Customer details">
        <p>Use customers&apos; names, numbers and addresses only for their order or booking. Don&apos;t send them adverts, share their details with others or keep them longer than you need.</p>
      </PolicySection>
      <PolicySection title="Suspension and leaving">
        <ul>
          <li>We can hide a product or rental, or suspend a shop, if these terms are broken or customers are at risk. You see the reason in your dashboard and can ask us to look again.</li>
          <li>While suspended, you must still finish open orders, confirmed bookings, returns and payments.</li>
          <li>
            You can stop selling at any time after finishing the same things.
          </li>
          <li>We don&apos;t refund plan fees if you leave or if you broke these terms. We refund the unused days if we suspended you by mistake or if we close the site.</li>
        </ul>
      </PolicySection>
      <PolicySection title="Changes">
        <p>If these terms change in a way that matters, we ask you to accept the new version in your dashboard. Sri Lankan law applies.</p>
      </PolicySection>
    </>
  );
}
