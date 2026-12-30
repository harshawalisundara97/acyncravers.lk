import type { Metadata } from "next";
import { PolicyPage } from "@/components/policies/policy-page";
import { SellerTerms } from "@/components/policies/seller-terms";
import { SELLER_TERMS_VERSION } from "@/lib/policies/rules";

export const metadata: Metadata = {
  title: "Seller terms",
  description: "The rules for shops on acyncravers.lk.",
  alternates: { canonical: "/policies/seller-terms" },
};

export default function SellerTermsPage() {
  return (
    <PolicyPage path="/policies/seller-terms" title="Seller terms" intro={`The rules for shops on acyncravers.lk. Version: ${SELLER_TERMS_VERSION}.`}>
      <SellerTerms />
    </PolicyPage>
  );
}
