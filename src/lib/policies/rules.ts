/** Policy pages (MP-01). The text lives in `src/app/policies/`; the seller terms in `components/policies/seller-terms.tsx`. */
export const POLICIES = [
  { href: "/policies/terms", label: "Terms" },
  { href: "/policies/privacy", label: "Privacy" },
  { href: "/policies/returns", label: "Returns & refunds" },
  { href: "/policies/delivery", label: "Delivery" },
  { href: "/policies/prohibited-items", label: "Prohibited items" },
  { href: "/policies/seller-terms", label: "Seller terms" },
] as const;

/**
 * Version of the seller terms that shops accept. Change it whenever their meaning changes: every shop is then asked
 * to accept again. Use the date the text takes effect ("2027-01-15"). While it starts with "draft", every policy page
 * says it isn't final; before changing that, clear all `<ToConfirm>` notes (a test checks this).
 */
export const SELLER_TERMS_VERSION: string = "draft-2";

export const POLICIES_ARE_DRAFT = SELLER_TERMS_VERSION.startsWith("draft");

/** The form sends the version it showed, so nobody accepts a text that changed after they opened the page. */
export function acceptsCurrentTerms(value: FormDataEntryValue | null): boolean {
  return value === SELLER_TERMS_VERSION;
}

export const TERMS_ERROR = "Read and accept the current seller terms. If they changed, reload the page to see the new version.";
