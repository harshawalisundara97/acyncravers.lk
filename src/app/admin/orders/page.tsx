import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PaymentStatus } from "@/generated/prisma/enums";
import type { Prisma } from "@/generated/prisma/client";
import { parseOption, parseSearch } from "@/lib/admin/rules";
import { requireRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { formatOrderDate, parsePage, payableTotals, STATUS_LABEL, STATUS_TONE } from "@/lib/orders/rules";
import { matchEveryWord, phoneMatches } from "@/lib/search";
import { formatLkr } from "@/lib/subscriptions/rules";

export const metadata: Metadata = { title: "Orders" };

const PAGE_SIZE = 50;
const PAYMENT_STATUSES = Object.values(PaymentStatus);
const OPEN = ["PENDING", "CONFIRMED", "SHIPPED"] as const;

export default function AdminOrdersPage({ searchParams }: PageProps<"/admin/orders">) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <h1 className="font-heading text-3xl font-bold tracking-tight">Orders</h1>
      <Suspense fallback={<p className="mt-8 text-muted-foreground">Loading…</p>}>
        <Orders searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Orders({ searchParams }: { searchParams: PageProps<"/admin/orders">["searchParams"] }) {
  await requireRole(["ADMIN"], "/admin/orders");
  const params = await searchParams;
  const q = parseSearch(params.q);
  const payment = parseOption(params.payment, PAYMENT_STATUSES);
  const openOnly = params.progress === "open";
  const page = parsePage(params.page);

  const where: Prisma.OrderWhereInput = {
    ...(payment ? { paymentStatus: payment } : {}),
    ...(openOnly ? { vendorOrders: { some: { status: { in: [...OPEN] } } } } : {}),
    ...(q
      ? {
          AND: matchEveryWord<Prisma.OrderWhereInput>(q, (contains) => [
            { orderNumber: contains },
            { shippingName: contains },
            ...phoneMatches(contains).map((shippingPhone) => ({ shippingPhone })),
          ]),
        }
      : {}),
  };
  const [total, orders] = await Promise.all([
    db.order.count({ where }),
    db.order.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        orderNumber: true,
        createdAt: true,
        shippingName: true,
        shippingDistrict: true,
        paymentMethod: true,
        paymentStatus: true,
        subtotalCents: true,
        shippingCents: true,
        discountCents: true,
        totalCents: true,
        customerId: true,
        vendorOrders: {
          select: { id: true, status: true, subtotalCents: true, shippingCents: true, discountCents: true, vendor: { select: { shopName: true } } },
        },
      },
    }),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const query = (extra: Record<string, string>) =>
    `/admin/orders?${new URLSearchParams({
      ...(q ? { q } : {}),
      ...(payment ? { payment } : {}),
      ...(openOnly ? { progress: "open" } : {}),
      ...extra,
    })}`;

  return (
    <>
      <form className="mt-6 flex flex-wrap items-center gap-3" role="search">
        <label htmlFor="q" className="sr-only">
          Search orders
        </label>
        <input
          id="q"
          name="q"
          defaultValue={q}
          placeholder="Order no., name or phone"
          className="h-8 min-w-0 flex-1 rounded-lg border border-input bg-transparent px-2.5 text-sm dark:bg-input/30"
        />
        <label htmlFor="payment" className="sr-only">
          Payment status
        </label>
        <select
          id="payment"
          name="payment"
          defaultValue={payment ?? ""}
          className="h-8 rounded-lg border border-input bg-transparent px-2 text-sm dark:bg-input/30"
        >
          <option value="">Any payment</option>
          {PAYMENT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="progress" value="open" defaultChecked={openOnly} /> In progress
        </label>
        <button type="submit" className="rounded-lg border border-border px-3 py-1 text-sm hover:bg-muted">
          Filter
        </button>
      </form>
      <p className="mt-4 text-sm text-muted-foreground">
        {total} {total === 1 ? "order" : "orders"}
      </p>
      {orders.length === 0 ? (
        <p className="mt-8 text-muted-foreground">No orders match.</p>
      ) : (
        <ul className="mt-4 divide-y divide-border rounded-xl border border-border">
          {orders.map((o) => {
            const payable = payableTotals(o, o.vendorOrders);
            return (
              <li key={o.id}>
                <Link href={`/admin/orders/${o.orderNumber}`} className="block p-4 hover:bg-muted/40">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-mono font-medium">{o.orderNumber}</span>
                    <span className="text-sm text-muted-foreground">{formatOrderDate(o.createdAt)}</span>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {o.shippingName} ({o.customerId ? "account" : "guest"}) · {o.shippingDistrict} ·{" "}
                    {formatLkr(payable.totalCents)} · {o.paymentMethod} {o.paymentStatus}
                  </p>
                  <p className="mt-1 flex flex-wrap gap-x-3 text-sm">
                    {o.vendorOrders.map((vo) => (
                      <span key={vo.id}>
                        {vo.vendor.shopName}: <span className={STATUS_TONE[vo.status]}>{STATUS_LABEL[vo.status]}</span>
                      </span>
                    ))}
                  </p>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {pages > 1 && (
        <nav aria-label="Pages" className="mt-6 flex items-center gap-4 text-sm">
          {page > 1 && <Link href={query({ page: String(page - 1) })} className="text-neon-cyan hover:underline">← Previous</Link>}
          <span className="text-muted-foreground">
            Page {page} of {pages}
          </span>
          {page < pages && <Link href={query({ page: String(page + 1) })} className="text-neon-cyan hover:underline">Next →</Link>}
        </nav>
      )}
    </>
  );
}
