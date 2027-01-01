import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { VendorStatus } from "@/generated/prisma/enums";
import { requireRole } from "@/lib/auth/guards";
import { formatDate } from "@/lib/dates";
import { db } from "@/lib/db";

export const metadata: Metadata = { title: "Vendor applications" };

const statuses = Object.values(VendorStatus);

/** Admin queue of vendor applications, filtered by status (default PENDING). */
export default function AdminVendorsPage({ searchParams }: PageProps<"/admin/vendors">) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-16">
      <h1 className="font-heading text-3xl font-bold tracking-tight">Vendor applications</h1>
      <Suspense fallback={<p className="mt-8 text-muted-foreground">Loading…</p>}>
        <VendorQueue searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function VendorQueue({ searchParams }: { searchParams: PageProps<"/admin/vendors">["searchParams"] }) {
  await requireRole(["ADMIN"], "/admin/vendors");
  const raw = (await searchParams).status;
  const status = statuses.find((s) => s === raw) ?? "PENDING";
  const vendors = await db.vendor.findMany({
    where: { status },
    orderBy: { updatedAt: status === "PENDING" ? "asc" : "desc" },
    take: 100,
    select: { id: true, shopName: true, updatedAt: true, user: { select: { email: true, name: true } } },
  });

  return (
    <>
      <nav aria-label="Filter by status" className="mt-6 flex flex-wrap gap-2">
        {statuses.map((s) => (
          <Link
            key={s}
            href={`/admin/vendors?status=${s}`}
            aria-current={s === status ? "page" : undefined}
            className={`rounded-full border px-3 py-1 text-sm ${
              s === status ? "border-neon-cyan text-neon-cyan" : "border-border text-muted-foreground hover:text-foreground"
            }`}
          >
            {s.charAt(0) + s.slice(1).toLowerCase()}
          </Link>
        ))}
      </nav>
      {vendors.length === 0 ? (
        <p className="mt-8 text-muted-foreground">No {status.toLowerCase()} {status === "SUSPENDED" ? "shops" : "applications"}.</p>
      ) : (
        <ul className="mt-8 divide-y divide-border rounded-xl border border-border">
          {vendors.map((v) => (
            <li key={v.id}>
              <Link
                href={`/admin/vendors/${v.id}`}
                className="flex flex-col gap-1 p-4 hover:bg-muted/40 sm:flex-row sm:items-center sm:justify-between"
              >
                <span className="font-medium">{v.shopName}</span>
                <span className="text-sm text-muted-foreground">
                  {v.user.name ?? v.user.email} · {formatDate(v.updatedAt)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
