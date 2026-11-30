import "server-only";
import { randomBytes } from "node:crypto";
import type { CartItem } from "@/lib/cart/cart";
import { db } from "@/lib/db";
import { visibleProductWhere } from "@/lib/subscriptions/rules";
import { claimCouponUse, loadCoupon } from "@/lib/coupons/server";
import type { CouponRow } from "@/lib/coupons/rules";
import { applyCoupon, buildOrderPlan, formatOrderNumber, type CartProblem, type OrderPlan, type PricedVariant } from "./rules";
import type { CheckoutInput } from "./schemas";

type Client = Pick<typeof db, "productVariant" | "order">;

/** Variants in the cart whose product is publicly visible right now (price + stock source of truth). */
export async function loadCartVariants(client: Client, variantIds: string[], now: Date): Promise<PricedVariant[]> {
  if (variantIds.length === 0) return [];
  const rows = await client.productVariant.findMany({
    where: { id: { in: variantIds }, product: visibleProductWhere(now) },
    select: {
      id: true,
      size: true,
      colour: true,
      priceCents: true,
      stock: true,
      product: {
        select: {
          id: true,
          name: true,
          slug: true,
          priceCents: true,
          images: { orderBy: { sortOrder: "asc" }, take: 1, select: { url: true } },
          vendor: { select: { id: true, shopName: true, slug: true } },
        },
      },
    },
  });
  return rows.map(({ product: { images, ...product }, ...v }) => ({
    ...v,
    product: { ...product, imageUrl: images[0]?.url ?? null },
  }));
}

/** Current prices/stock for a cart, split per vendor. */
export async function quoteItems(items: CartItem[], now: Date): Promise<OrderPlan> {
  const variants = await loadCartVariants(db, items.map((i) => i.variantId), now);
  return buildOrderPlan(items, variants);
}

export const UNKNOWN_COUPON = "That coupon code isn't valid.";

/** Cart quote with an optional coupon; an unusable coupon leaves the plan undiscounted + `couponError`. */
export async function quoteWithCoupon(
  items: CartItem[],
  couponCode: string | null,
  now: Date,
): Promise<{ plan: OrderPlan; couponError?: string }> {
  const plan = await quoteItems(items, now);
  if (!couponCode || plan.vendors.length === 0) return { plan };
  const coupon = await loadCoupon(db, couponCode);
  if (!coupon) return { plan, couponError: UNKNOWN_COUPON };
  const applied = applyCoupon(plan, coupon, now);
  return applied.ok ? { plan: applied.plan } : { plan, couponError: applied.error };
}

export class CheckoutError extends Error {
  constructor(readonly problems: CartProblem[]) {
    super("Cart cannot be checked out.");
  }
}

/** The coupon entered at checkout can't be used (nothing written); the message is for the customer. */
export class CouponError extends Error {}

/** The chosen payment method can't be used for this order (nothing written); the message is for the customer. */
export class PaymentError extends Error {}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: unknown }).code === "P2002";
}

export type PlaceOrderInput = {
  items: CartItem[];
  contact: CheckoutInput;
  customerId: string | null;
  now: Date;
  /** Normalised (upper-case) code, or null for no coupon. */
  couponCode?: string | null;
  /** COD (default) or PAYHERE: a card order waits for PayHere's notification to become PAID. */
  paymentMethod?: "COD" | "PAYHERE";
};

/**
 * Create one Order + one VendorOrder per vendor (COD or PayHere card) in a single transaction.
 * Prices and visibility are re-read inside the transaction; each variant's stock is decremented
 * with a conditional update (`stock >= qty`), so two buyers racing for the last unit can't both win.
 * A coupon is re-read and re-checked here too, and one use is claimed with a conditional update.
 * Throws `CheckoutError` (nothing written) when any line is unavailable or short, and
 * `CouponError` when the coupon can't be used (it is never silently dropped). Stock is taken for card
 * orders too: an unpaid one is released (stock + coupon use back) on failure, cancel or expiry.
 */
export async function placeCodOrder({ items, contact, customerId, now, couponCode = null, paymentMethod = "COD" }: PlaceOrderInput) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await db.$transaction(async (tx) => {
        const variants = await loadCartVariants(tx, items.map((i) => i.variantId), now);
        let plan = buildOrderPlan(items, variants);
        if (plan.problems.length > 0) throw new CheckoutError(plan.problems);
        if (plan.vendors.length === 0) throw new CheckoutError([]);

        let coupon: CouponRow | null = null;
        if (couponCode) {
          coupon = await loadCoupon(tx, couponCode);
          if (!coupon) throw new CouponError(UNKNOWN_COUPON);
          const applied = applyCoupon(plan, coupon, now);
          if (!applied.ok) throw new CouponError(applied.error);
          plan = applied.plan;
        }
        if (paymentMethod === "PAYHERE" && plan.totalCents <= 0) {
          throw new PaymentError("Nothing to pay by card for this order — choose cash on delivery.");
        }

        // Lock rows in a stable order to avoid deadlocks between concurrent checkouts.
        const lines = plan.vendors.flatMap((g) => g.lines).sort((a, b) => a.variantId.localeCompare(b.variantId));
        for (const line of lines) {
          const { count } = await tx.productVariant.updateMany({
            where: { id: line.variantId, stock: { gte: line.quantity }, product: visibleProductWhere(now) },
            data: { stock: { decrement: line.quantity } },
          });
          if (count !== 1) {
            const fresh = await tx.productVariant.findUnique({ where: { id: line.variantId }, select: { stock: true } });
            throw new CheckoutError([
              { variantId: line.variantId, kind: "insufficient", available: Math.max(0, fresh?.stock ?? 0), productName: line.productName },
            ]);
          }
        }

        if (coupon && !(await claimCouponUse(tx, coupon, now))) {
          throw new CouponError("This coupon has just been used up or ended.");
        }

        return tx.order.create({
          data: {
            orderNumber: formatOrderNumber(now, randomBytes(6)),
            customerId,
            guestEmail: customerId ? null : (contact.email ?? null),
            guestPhone: customerId ? null : contact.phone,
            shippingName: contact.fullName,
            shippingPhone: contact.phone,
            shippingLine1: contact.line1,
            shippingLine2: contact.line2 ?? null,
            shippingCity: contact.city,
            shippingDistrict: contact.district,
            shippingPostal: contact.postalCode ?? null,
            paymentMethod,
            paymentStatus: "PENDING",
            subtotalCents: plan.subtotalCents,
            shippingCents: plan.shippingCents,
            couponId: coupon?.id ?? null,
            couponCode: coupon?.code ?? null,
            discountCents: plan.discountCents,
            totalCents: plan.totalCents,
            vendorOrders: {
              create: plan.vendors.map((g) => ({
                vendorId: g.vendorId,
                subtotalCents: g.subtotalCents,
                shippingCents: g.shippingCents,
                discountCents: g.discountCents,
                items: {
                  create: g.lines.map((l) => ({
                    productId: l.productId,
                    variantId: l.variantId,
                    productName: l.productName,
                    variantLabel: l.variantLabel,
                    unitPriceCents: l.unitPriceCents,
                    quantity: l.quantity,
                  })),
                },
              })),
            },
          },
          select: {
            id: true,
            orderNumber: true,
            totalCents: true,
            shippingName: true,
            shippingPhone: true,
            shippingLine1: true,
            shippingCity: true,
          },
        });
      });
    } catch (error) {
      // Order number collision (very unlikely): retry with a fresh one.
      if (isUniqueViolation(error) && attempt < 2) continue;
      throw error;
    }
  }
}
