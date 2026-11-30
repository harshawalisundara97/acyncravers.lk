"use client";

import Image from "next/image";
import Link from "next/link";
import { ImageOff, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MAX_LINE_QUANTITY } from "@/lib/cart/cart";
import { cartActions } from "@/lib/cart/use-cart";
import type { OrderPlan } from "@/lib/checkout/rules";
import { formatLkr } from "@/lib/subscriptions/rules";
import { QuantityInput } from "./quantity-input";

/** Cart lines grouped per shop (each shop ships its own part of the order). */
export function CartLines({ plan, editable }: { plan: OrderPlan; editable: boolean }) {
  return (
    <div className="flex flex-col gap-6">
      {plan.vendors.map((group) => (
        <section key={group.vendorId} aria-label={`Items from ${group.shopName}`} className="rounded-xl border border-border bg-card">
          <header className="flex items-center justify-between gap-2 border-b border-border px-4 py-3 text-sm">
            <span>
              Shipped by{" "}
              <Link href={`/shop/${group.shopSlug}`} className="font-medium text-neon-cyan hover:underline">
                {group.shopName}
              </Link>
            </span>
            <span className="text-right text-muted-foreground tabular-nums">
              {formatLkr(group.subtotalCents)}
              {group.discountCents > 0 && <span className="block text-neon-lime">−{formatLkr(group.discountCents)} coupon</span>}
            </span>
          </header>
          <ul className="divide-y divide-border">
            {group.lines.map((line) => (
              <li key={line.variantId} className="flex gap-3 p-4">
                <div className="relative size-16 shrink-0 overflow-hidden rounded-lg bg-muted sm:size-20">
                  {line.imageUrl ? (
                    <Image src={line.imageUrl} alt="" fill sizes="80px" className="object-cover" />
                  ) : (
                    <div className="flex size-full items-center justify-center text-muted-foreground" aria-hidden>
                      <ImageOff className="size-5" />
                    </div>
                  )}
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link href={line.href} className="font-medium break-words hover:text-neon-cyan">
                        {line.productName}
                      </Link>
                      {line.variantLabel && <p className="text-sm text-muted-foreground">{line.variantLabel}</p>}
                      <p className="text-sm text-muted-foreground">{formatLkr(line.unitPriceCents)} each</p>
                    </div>
                    <p className="shrink-0 text-sm font-medium tabular-nums">{formatLkr(line.lineTotalCents)}</p>
                  </div>
                  {editable ? (
                    <div className="flex items-center gap-2">
                      <QuantityInput
                        value={line.quantity}
                        max={Math.min(line.stock, MAX_LINE_QUANTITY)}
                        onChange={(q) => cartActions.setQuantity(line.variantId, q)}
                        label={`Quantity of ${line.productName}`}
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`Remove ${line.productName}`}
                        onClick={() => cartActions.remove(line.variantId)}
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">Qty {line.quantity}</p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** Subtotal / delivery / coupon / total rows. */
export function OrderTotals({
  subtotalCents,
  shippingCents,
  totalCents,
  discountCents = 0,
  couponCode,
}: Pick<OrderPlan, "subtotalCents" | "shippingCents" | "totalCents"> & { discountCents?: number; couponCode?: string | null }) {
  return (
    <dl className="flex flex-col gap-2 text-sm">
      <div className="flex justify-between">
        <dt className="text-muted-foreground">Subtotal</dt>
        <dd className="tabular-nums">{formatLkr(subtotalCents)}</dd>
      </div>
      <div className="flex justify-between">
        <dt className="text-muted-foreground">Delivery</dt>
        <dd className="tabular-nums">{shippingCents === 0 ? "Arranged by each shop" : formatLkr(shippingCents)}</dd>
      </div>
      {discountCents > 0 && (
        <div className="flex justify-between gap-2">
          <dt className="min-w-0 break-words text-muted-foreground">Coupon{couponCode && <span className="font-mono"> {couponCode}</span>}</dt>
          <dd className="shrink-0 tabular-nums text-neon-lime">−{formatLkr(discountCents)}</dd>
        </div>
      )}
      <div className="flex justify-between border-t border-border pt-2 text-base font-semibold">
        <dt>Total</dt>
        <dd className="tabular-nums text-neon-lime">{formatLkr(totalCents)}</dd>
      </div>
    </dl>
  );
}
