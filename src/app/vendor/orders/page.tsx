import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import {
  STATUS_LABEL,
  STATUS_TONE,
  VENDOR_ORDER_STATUSES,
  formatOrderDate,
  parsePage,
  parseStatusFilter,
  partTotalCents,
  vendorVisibleOrderWhere,
} from "@/lib/orders/rules";
import { formatLkr } from "@/lib/subscriptions/rules";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Orders" };

const PAGE_SIZE = 20;

/** The vendor's own VendorOrders, newest first, filterable by status. */
export default function VendorOrdersPage({ searchParams }: PageProps<"/vendor/orders">) {
  return (
    <div className="mx-auto max-w-5xl px-4 py-16">
      <Link href="/vendor" className="text-sm text-neon-cyan hover:underline">
        ← Dashboard
      </Link>
      <h1 className="mt-4 font-heading text-3xl font-bold tracking-tight">Orders</h1>
      <Suspense fallback={<p className="mt-8 text-muted-foreground">Loading…</p>}>
        <OrderList searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

function listHref(status: string | undefined, page = 1) {
  const params = new URLSearchParams();
  if (status) params.set("status", status);
  if (page > 1) params.set("page", String(page));
  const qs = params.toString();
  return qs ? `/vendor/orders?${qs}` : "/vendor/orders";
}

async function OrderList({ searchParams }: Pick<PageProps<"/vendor/orders">, "searchParams">) {
  const user = await requireRole(["VENDOR"], "/vendor/orders");
  const vendor = await db.vendor.findUnique({ where: { userId: user.id }, select: { id: true } });
  if (!vendor) return <p className="mt-8 text-muted-foreground">No shop found for your account.</p>;

  const sp = await searchParams;
  const status = parseStatusFilter(sp.status);
  const page = parsePage(sp.page);

  const [counts, rows] = await Promise.all([
    db.vendorOrder.groupBy({ by: ["status"], where: { vendorId: vendor.id, ...vendorVisibleOrderWhere() }, _count: { _all: true } }),
    db.vendorOrder.findMany({
      where: { vendorId: vendor.id, ...vendorVisibleOrderWhere(), ...(status ? { status } : {}) },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE + 1,
      select: {
        id: true,
        status: true,
        subtotalCents: true,
        shippingCents: true,
        discountCents: true,
        createdAt: true,
        order: { select: { orderNumber: true, shippingName: true, shippingCity: true, shippingDistrict: true } },
        items: { select: { quantity: true } },
      },
    }),
  ]);
  const countOf = (s: string) => counts.find((c) => c.status === s)?._count._all ?? 0;
  const total = counts.reduce((sum, c) => sum + c._count._all, 0);
  const hasMore = rows.length > PAGE_SIZE;
  const orders = rows.slice(0, PAGE_SIZE);

  const tabs = [{ value: undefined, label: "All", count: total }, ...VENDOR_ORDER_STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s], count: countOf(s) }))];

  return (
    <>
      <nav aria-label="Filter by status" className="mt-8 flex flex-wrap gap-2 text-sm">
        {tabs.map((tab) => (
          <Link
            key={tab.label}
            href={listHref(tab.value)}
            aria-current={tab.value === status ? "page" : undefined}
            className={cn(
              "rounded-full border border-border px-3 py-1 text-muted-foreground hover:text-neon-cyan",
              tab.value === status && "border-primary text-foreground",
            )}
          >
            {tab.label} <span className="tabular-nums">({tab.count})</span>
          </Link>
        ))}
      </nav>

      {orders.length === 0 ? (
        <p className="mt-8 text-muted-foreground">{total === 0 ? "No orders yet." : "No orders with this status."}</p>
      ) : (
        <ul className="mt-6 divide-y divide-border rounded-xl border border-border">
          {orders.map((vo) => {
            const units = vo.items.reduce((sum, i) => sum + i.quantity, 0);
            return (
              <li key={vo.id}>
                <Link href={`/vendor/orders/${vo.id}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 p-4 hover:bg-muted/40">
                  <div className="min-w-0">
                    <p className="font-mono text-sm">{vo.order.orderNumber}</p>
                    <p className="truncate text-sm text-muted-foreground">
                      {vo.order.shippingName} · {vo.order.shippingCity}, {vo.order.shippingDistrict}
                    </p>
                    <p className="text-xs text-muted-foreground">{formatOrderDate(vo.createdAt)}</p>
                  </div>
                  <div className="text-right">
                    <p className="tabular-nums">{formatLkr(partTotalCents(vo))}</p>
                    <p className="text-xs text-muted-foreground">
                      {units} {units === 1 ? "item" : "items"}
                    </p>
                    <p className={cn("text-xs font-medium", STATUS_TONE[vo.status])}>{STATUS_LABEL[vo.status]}</p>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {(page > 1 || hasMore) && (
        <nav aria-label="Pages" className="mt-6 flex justify-between text-sm">
          {page > 1 ? (
            <Link href={listHref(status, page - 1)} className="text-neon-cyan hover:underline">
              ← Newer
            </Link>
          ) : (
            <span />
          )}
          {hasMore && (
            <Link href={listHref(status, page + 1)} className="text-neon-cyan hover:underline">
              Older →
            </Link>
          )}
        </nav>
      )}
    </>
  );
}
