import "server-only";
import { randomBytes } from "node:crypto";
import type { CartItem } from "@/lib/cart/cart";
import { db } from "@/lib/db";
import { commissionBase, commissionOn } from "@/lib/finance/rules";
import { getPlatformSettings } from "@/lib/finance/server";
import { purchasableProductWhere } from "@/lib/subscriptions/rules";
import { claimCouponUse, loadCoupon } from "@/lib/coupons/server";
import type { CouponRow } from "@/lib/coupons/rules";
import type { Prisma } from "@/generated/prisma/client";
import { MAX_OPEN_GUEST_COD, applyCoupon, buildOrderPlan, formatOrderNumber, type CartProblem, type OrderPlan, type PricedVariant } from "./rules";
import type { CheckoutInput } from "./schemas";

type Client = Pick<typeof db, "productVariant" | "order">;

/** Variants in the cart whose product can be bought right now: visible, not from a demo shop (price + stock source of truth). */
export async function loadCartVariants(client: Client, variantIds: string[], now: Date): Promise<PricedVariant[]> {
  if (variantIds.length === 0) return [];
  const rows = await client.productVariant.findMany({
    where: { id: { in: variantIds }, product: purchasableProductWhere(now) },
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
          vendor: {
            select: {
              id: true,
              shopName: true,
              slug: true,
              deliveryFeeCents: true,
              freeDeliveryOverCents: true,
              deliveryRates: { select: { district: true, feeCents: true } },
            },
          },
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
export async function quoteItems(items: CartItem[], now: Date, district: string | null = null): Promise<OrderPlan> {
  const variants = await loadCartVariants(db, items.map((i) => i.variantId), now);
  return buildOrderPlan(items, variants, district);
}

export const UNKNOWN_COUPON = "That coupon code isn't valid.";

/** Cart quote with an optional coupon; an unusable coupon leaves the plan undiscounted + `couponError`. */
export async function quoteWithCoupon(
  items: CartItem[],
  couponCode: string | null,
  now: Date,
  district: string | null = null,
): Promise<{ plan: OrderPlan; couponError?: string }> {
  const plan = await quoteItems(items, now, district);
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

/** Prices or delivery fees changed since the customer saw the total (nothing written). */
export class TotalChangedError extends Error {}

/** This phone number has too many open guest cash orders (nothing written). */
export class GuestLimitError extends Error {}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: unknown }).code === "P2002";
}

const PLACED_ORDER = {
  id: true,
  orderNumber: true,
  totalCents: true,
  shippingName: true,
  shippingPhone: true,
  shippingLine1: true,
  shippingCity: true,
  paymentMethod: true,
  paymentStatus: true,
  createdAt: true,
} as const;

/** What the customer typed or chose, to tell a plain repeat from one with corrected details. */
const PLACED_DETAILS = { shippingLine2: true, shippingDistrict: true, shippingPostal: true, guestEmail: true, couponCode: true } as const;

type PlacedDetails = Prisma.OrderGetPayload<{ select: typeof PLACED_ORDER & typeof PLACED_DETAILS }>;

function asksForSomethingElse(placed: PlacedDetails, { contact, customerId, couponCode = null, paymentMethod = "COD" }: PlaceOrderInput): boolean {
  return (
    placed.shippingName !== contact.fullName ||
    placed.shippingPhone !== contact.phone ||
    placed.shippingLine1 !== contact.line1 ||
    placed.shippingLine2 !== (contact.line2 ?? null) ||
    placed.shippingCity !== contact.city ||
    placed.shippingDistrict !== contact.district ||
    placed.shippingPostal !== (contact.postalCode ?? null) ||
    (customerId === null && placed.guestEmail !== (contact.email ?? null)) || // not stored for signed-in customers
    placed.couponCode !== couponCode ||
    placed.paymentMethod !== paymentMethod
  );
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
  /** The total the customer agreed to; a different current total refuses the order. */
  expectedTotalCents?: number;
  /** Random key for this cart from the browser; the same customer sending it again gets the first order back. */
  checkoutKey?: string | null;
};

/**
 * Create one Order + one VendorOrder per vendor (COD or PayHere card) in a single transaction.
 * Prices and visibility are re-read inside the transaction; each variant's stock is decremented
 * with a conditional update (`stock >= qty`), so two buyers racing for the last unit can't both win.
 * A coupon is re-read and re-checked here too, and one use is claimed with a conditional update.
 * Guest cash orders are capped per phone number (`GuestLimitError`), counted under a lock on that number.
 * A repeat of a request already placed (same `checkoutKey` and customer) returns that order with
 * `repeated: true` and writes nothing (`changed: true` when it asked for other details, which are not saved); simultaneous repeats wait for each other on a lock.
 * Throws `CheckoutError` (nothing written) when any line is unavailable or short, and
 * `CouponError` when the coupon can't be used (it is never silently dropped). Stock is taken for card
 * orders too: an unpaid one is released (stock + coupon use back) on failure, cancel or expiry.
 */
export async function placeCodOrder(input: PlaceOrderInput) {
  const { items, contact, customerId, now, couponCode = null, paymentMethod = "COD", expectedTotalCents, checkoutKey = null } = input;
  const ownKey = checkoutKey && `${customerId ?? "guest"}:${checkoutKey}`;
  for (let attempt = 0; ; attempt++) {
    try {
      return await db.$transaction(async (tx) => {
        // First, before prices and stock: the first order may have changed them.
        if (ownKey) {
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`checkout:${ownKey}`}, 0))`;
          const placed = await tx.order.findUnique({ where: { checkoutKey: ownKey }, select: { ...PLACED_ORDER, ...PLACED_DETAILS } });
          if (placed) return { ...placed, repeated: true, changed: asksForSomethingElse(placed, input) };
        }

        const variants = await loadCartVariants(tx, items.map((i) => i.variantId), now);
        let plan = buildOrderPlan(items, variants, contact.district);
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
        if (expectedTotalCents !== undefined && plan.totalCents !== expectedTotalCents) throw new TotalChangedError();
        if (paymentMethod === "PAYHERE" && plan.totalCents <= 0) {
          throw new PaymentError("Nothing to pay by card for this order — choose cash on delivery.");
        }

        if (customerId === null && paymentMethod === "COD") {
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`guest-cod:${contact.phone}`}, 0))`;
          const open = await tx.order.count({
            where: {
              customerId: null,
              guestPhone: contact.phone,
              paymentMethod: "COD",
              vendorOrders: { some: { status: { in: ["PENDING", "CONFIRMED", "SHIPPED"] } } },
            },
          });
          if (open >= MAX_OPEN_GUEST_COD) throw new GuestLimitError();
        }

        // Lock rows in a stable order to avoid deadlocks between concurrent checkouts.
        const lines = plan.vendors.flatMap((g) => g.lines).sort((a, b) => a.variantId.localeCompare(b.variantId));
        for (const line of lines) {
          const { count } = await tx.productVariant.updateMany({
            where: { id: line.variantId, stock: { gte: line.quantity }, product: purchasableProductWhere(now) },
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

        // The commission rate is fixed on the order now; it becomes due when the shop delivers.
        const settings = await getPlatformSettings(tx);
        const shops = await tx.vendor.findMany({
          where: { id: { in: plan.vendors.map((g) => g.vendorId) } },
          select: { id: true, commissionBps: true },
        });
        const rateOf = (vendorId: string) => shops.find((s) => s.id === vendorId)?.commissionBps ?? settings.commissionBps;

        const created = await tx.order.create({
          data: {
            orderNumber: formatOrderNumber(now, randomBytes(6)),
            checkoutKey: ownKey,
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
                // An acyncravers.lk coupon is paid by the platform; a shop's own coupon by that shop.
                platformDiscountCents: coupon && coupon.vendorId === null ? g.discountCents : 0,
                commissionBps: rateOf(g.vendorId),
                commissionCents: commissionOn(commissionBase(g), rateOf(g.vendorId)),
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
          select: PLACED_ORDER,
        });
        return { ...created, repeated: false, changed: false };
      });
    } catch (error) {
      // Order number collision (very unlikely): retry with a fresh one.
      if (isUniqueViolation(error) && attempt < 2) continue;
      throw error;
    }
  }
}
