import type { Metadata } from "next";
import Link from "next/link";
import { PolicyPage, PolicySection, ToConfirm, policyLink } from "@/components/policies/policy-page";

export const metadata: Metadata = {
  title: "Privacy",
  description: "What personal data acyncravers.lk keeps, why, and who can see it.",
  alternates: { canonical: "/policies/privacy" },
};

export default function PrivacyPage() {
  return (
    <PolicyPage path="/policies/privacy" title="Privacy" intro="What we keep about you, why we keep it, and who can see it.">
      <PolicySection title="Who is responsible">
        <p>
          <ToConfirm>registered business name and address</ToConfirm> runs acyncravers.lk and decides how your data is used. For any question about your data, contact us from the{" "}
          <Link href="/help" className={policyLink}>
            Help page
          </Link>
          .
        </p>
      </PolicySection>
      <PolicySection title="What we keep, and why">
        <ul>
          <li>
            <strong>Orders:</strong> your name, mobile number, delivery address, email if you give one, and what you bought, so the shop can deliver and handle returns.
          </li>
          <li>
            <strong>Rentals:</strong> your name, mobile number, dates, event location and notes to the shop.
          </li>
          <li>
            <strong>Accounts:</strong> your name, email, password (stored scrambled, so we can&apos;t read it), wishlist and reviews. If you sign in with Google, we get your name, email and picture from Google.
          </li>
          <li>
            <strong>Shops:</strong> the owner&apos;s mobile number, NIC number, photos of the NIC or business registration, bank details, bank slips, sales and payment records. We use them to check who runs a shop and to settle money.
          </li>
          <li>
            <strong>Safety:</strong> we count sign-in and order attempts to stop abuse. For this we store scrambled codes, not your email or internet address.
          </li>
        </ul>
        <p>
          <ToConfirm>the legal ground for each use under the Personal Data Protection Act</ToConfirm>
        </p>
      </PolicySection>
      <PolicySection title="Who can see it">
        <ul>
          <li>
            <strong>The shop you order or rent from</strong> sees your name, mobile number, address or event location, your notes and, for orders, your email if we have one. Its courier gets what it needs to deliver.
          </li>
          <li>
            <strong>Our admins</strong> see orders, shops and shop documents when they need to help or check something.
          </li>
          <li>
            <strong>Everyone</strong> sees product reviews with your first name, and a shop&apos;s name and the contact number it chose to publish.
          </li>
          <li>
            <strong>Companies that run parts of the site for us:</strong> Vercel (website) and Neon (database), both in Singapore, Cloudinary (pictures and documents), Notify.lk (SMS), Resend (email), Google (only if you sign in with it) and PayHere (only if you pay by card). <ToConfirm>in which countries Cloudinary, Notify.lk, Resend, Google and PayHere keep data</ToConfirm>
          </li>
        </ul>
        <p>We don&apos;t sell your data.</p>
        <p>Some pictures on the site load from other companies&apos; servers, which see your internet address when they do. WhatsApp and ticket links take you to those services, where their own rules apply.</p>
      </PolicySection>
      <PolicySection title="Cookies and your browser">
        <ul>
          <li>A sign-in cookie keeps you signed in.</li>
          <li>One cookie remembers up to 10 recent orders for 30 days, so you can open them without an account.</li>
          <li>Your cart and chosen district are saved in your own browser.</li>
        </ul>
        <p>We don&apos;t use advertising or tracking cookies.</p>
      </PolicySection>
      <PolicySection title="How long we keep it">
        <ul>
          <li>
            <strong>Orders, bookings and money records:</strong> 6 years, because we need them for returns, accounts and tax. <ToConfirm>that 6 years is the right period</ToConfirm>
          </li>
          <li>
            <strong>Accounts:</strong> until you ask us to delete yours.
          </li>
          <li>
            <strong>Shop documents, such as NIC photos:</strong> until 1 year after the shop closes.
          </li>
          <li>
            <strong>Shop applications we turned down:</strong> 6 months.
          </li>
        </ul>
      </PolicySection>
      <PolicySection title="Your choices">
        <p>
          You can ask to see, correct or delete your data from the{" "}
          <Link href="/help" className={policyLink}>
            Help page
          </Link>
          . We may first check that it is really you, and we may have to keep some records by law. <ToConfirm>how fast you answer, and how to complain to the Data Protection Authority</ToConfirm>
        </p>
      </PolicySection>
    </PolicyPage>
  );
}
