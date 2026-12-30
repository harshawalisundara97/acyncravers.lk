import { SELLER_TERMS_VERSION } from "@/lib/policies/rules";
import { PolicyLink } from "./policy-links";

/** Required tick box; its value is the version shown, which the server checks and stores. */
export function AcceptTermsField() {
  return (
    <label className="flex cursor-pointer items-start gap-3 text-sm">
      <input type="checkbox" name="sellerTerms" value={SELLER_TERMS_VERSION} required className="mt-1 size-4 shrink-0 accent-[var(--neon-cyan)]" />
      <span>
        I have read and accept the <PolicyLink href="/policies/seller-terms">Seller terms</PolicyLink> and the{" "}
        <PolicyLink href="/policies/prohibited-items">Prohibited items</PolicyLink> list.
      </span>
    </label>
  );
}
