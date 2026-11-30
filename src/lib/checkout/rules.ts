import { effectivePriceCents, variantLabel } from "@/lib/storefront/catalog";
import type { CartItem } from "@/lib/cart/cart";
import { allocateDiscount, couponUnusableReason, couponValueLabel, type CouponRow } from "@/lib/coupons/rules";

/** A variant as read from the DB for pricing (only publicly visible products are loaded). */
export type PricedVariant = {
  id: string;
  size: string | null;
  colour: string | null;
  priceCents: number | null;
  stock: number;
  product: {
    id: string;
    name: string;
    slug: string;
    priceCents: number;
    imageUrl: string | null;
    vendor: { id: string; shopName: string; slug: string };
  };
};

export type OrderLine = {
  variantId: string;
  productId: string;
  productName: string;
  variantLabel: string | null;
  href: string;
  imageUrl: string | null;
  unitPriceCents: number;
  quantity: number;
  lineTotalCents: number;
  stock: number;
};

export type VendorGroup = {
  vendorId: string;
  shopName: string;
  shopSlug: string;
  lines: OrderLine[];
  subtotalCents: number;
  shippingCents: number;
  /** This shop part's share of the order coupon (0 without one). */
  discountCents: number;
};

export type CartProblem =
  | { variantId: string; kind: "unavailable" }
  | { variantId: string; kind: "insufficient"; available: number; productName: string };

export type OrderPlan = {
  vendors: VendorGroup[];
  problems: CartProblem[];
  subtotalCents: number;
  shippingCents: number;
  discountCents: number;
  /** subtotal + shipping − discount */
  totalCents: number;
  itemCount: number;
  /** The applied coupon (null without one). */
  coupon: { code: string; label: string } | null;
};

/** Shipping per vendor order. Vendors ship themselves; fees are not modelled yet (0). */
export const VENDOR_SHIPPING_CENTS = 0;

/**
 * Price a cart against current DB data and split it into one group per vendor.
 * Missing variants (hidden, archived, deleted) and quantities above stock become `problems`;
 * those lines are left out of the totals. All money is integer LKR cents.
 */
export function buildOrderPlan(items: CartItem[], variants: PricedVariant[]): OrderPlan {
  const byId = new Map(variants.map((v) => [v.id, v]));
  const groups = new Map<string, VendorGroup>();
  const problems: CartProblem[] = [];

  for (const item of items) {
    const v = byId.get(item.variantId);
    if (!v) {
      problems.push({ variantId: item.variantId, kind: "unavailable" });
      continue;
    }
    if (item.quantity > v.stock) {
      problems.push({ variantId: v.id, kind: "insufficient", available: Math.max(0, v.stock), productName: v.product.name });
      continue;
    }
    const unit = effectivePriceCents(v.product.priceCents, v);
    const label = v.size || v.colour ? variantLabel(v) : null;
    const vendor = v.product.vendor;
    let group = groups.get(vendor.id);
    if (!group) {
      group = { vendorId: vendor.id, shopName: vendor.shopName, shopSlug: vendor.slug, lines: [], subtotalCents: 0, shippingCents: VENDOR_SHIPPING_CENTS, discountCents: 0 };
      groups.set(vendor.id, group);
    }
    group.lines.push({
      variantId: v.id,
      productId: v.product.id,
      productName: v.product.name,
      variantLabel: label,
      href: `/shop/${vendor.slug}/${v.product.slug}`,
      imageUrl: v.product.imageUrl,
      unitPriceCents: unit,
      quantity: item.quantity,
      lineTotalCents: unit * item.quantity,
      stock: v.stock,
    });
    group.subtotalCents += unit * item.quantity;
  }

  const vendors = [...groups.values()];
  const subtotalCents = vendors.reduce((s, g) => s + g.subtotalCents, 0);
  const shippingCents = vendors.reduce((s, g) => s + g.shippingCents, 0);
  const itemCount = vendors.reduce((s, g) => s + g.lines.reduce((n, l) => n + l.quantity, 0), 0);
  return { vendors, problems, subtotalCents, shippingCents, discountCents: 0, totalCents: subtotalCents + shippingCents, itemCount, coupon: null };
}

export type CouponResult = { ok: true; plan: OrderPlan } | { ok: false; error: string };

/**
 * Apply a coupon to a priced cart (T-18): checks it is usable now and applies to these shops,
 * then sets each shop part's discount (item subtotals only, never shipping) and the totals.
 */
export function applyCoupon(plan: OrderPlan, coupon: CouponRow, now: Date): CouponResult {
  const unusable = couponUnusableReason(coupon, now);
  if (unusable) return { ok: false, error: unusable };
  const shares = allocateDiscount(coupon, plan.vendors);
  if (!shares) {
    return { ok: false, error: coupon.vendorId ? "This coupon is for a shop that isn't in your cart." : "Your cart is empty." };
  }
  const vendors = plan.vendors.map((g, i) => ({ ...g, discountCents: shares[i] }));
  const discountCents = shares.reduce((s, n) => s + n, 0);
  return {
    ok: true,
    plan: {
      ...plan,
      vendors,
      discountCents,
      totalCents: plan.subtotalCents + plan.shippingCents - discountCents,
      coupon: { code: coupon.code, label: couponValueLabel(coupon.type, coupon.value) },
    },
  };
}

/** Human-readable message for cart problems (checkout refuses while any exist). */
export function problemMessage(problems: CartProblem[]): string | null {
  if (problems.length === 0) return null;
  const p = problems[0];
  const more = problems.length > 1 ? ` (and ${problems.length - 1} more item${problems.length > 2 ? "s" : ""})` : "";
  if (p.kind === "unavailable") return `An item in your cart is no longer available${more}. Review your cart.`;
  if (p.available === 0) return `${p.productName} is out of stock${more}. Review your cart.`;
  return `Only ${p.available} of ${p.productName} left${more}. Review your cart.`;
}

const ORDER_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"; // no 0/O/1/I

/** "ACR-251125-7K3QXM": date (UTC, YYMMDD) + 6 random characters from `randomBytes`. */
export function formatOrderNumber(now: Date, randomBytes: Uint8Array): string {
  const date = now.toISOString().slice(2, 10).replaceAll("-", "");
  const suffix = Array.from(randomBytes.slice(0, 6), (b) => ORDER_ALPHABET[b % ORDER_ALPHABET.length]).join("");
  return `ACR-${date}-${suffix}`;
}
