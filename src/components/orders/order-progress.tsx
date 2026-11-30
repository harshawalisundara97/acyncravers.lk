import type { VendorOrderStatus } from "@/generated/prisma/enums";
import { STATUS_LABEL, STATUS_TONE, formatOrderDate } from "@/lib/orders/rules";
import { cn } from "@/lib/utils";

export type ProgressOrder = {
  status: VendorOrderStatus;
  createdAt: Date;
  shippedAt: Date | null;
  deliveredAt: Date | null;
  cancelledAt: Date | null;
  courier: string | null;
  trackingNumber: string | null;
};

/** Status + timeline of one vendor's part of an order, with courier and tracking number once shipped. */
export function OrderProgress({ order, hideStatus = false }: { order: ProgressOrder; hideStatus?: boolean }) {
  const steps = [
    { label: "Placed", at: order.createdAt },
    order.shippedAt && { label: "Shipped", at: order.shippedAt },
    order.deliveredAt && { label: "Delivered", at: order.deliveredAt },
    order.cancelledAt && { label: "Cancelled", at: order.cancelledAt },
  ].filter((s): s is { label: string; at: Date } => Boolean(s));

  return (
    <div className="flex flex-col gap-2 text-sm">
      {!hideStatus && <p className={cn("font-medium", STATUS_TONE[order.status])}>{STATUS_LABEL[order.status]}</p>}
      {order.courier && (
        <p>
          <span className="text-muted-foreground">Courier:</span> {order.courier}
          {order.trackingNumber && (
            <>
              {" · "}
              <span className="text-muted-foreground">Tracking no.:</span>{" "}
              <span className="font-mono break-all">{order.trackingNumber}</span>
            </>
          )}
        </p>
      )}
      <ol className="flex flex-col gap-0.5 text-xs text-muted-foreground">
        {steps.map((s) => (
          <li key={s.label}>
            {s.label} · {formatOrderDate(s.at)}
          </li>
        ))}
      </ol>
    </div>
  );
}
