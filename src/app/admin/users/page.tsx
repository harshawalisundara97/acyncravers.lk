import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Role } from "@/generated/prisma/enums";
import type { Prisma } from "@/generated/prisma/client";
import { parseOption, parseSearch } from "@/lib/admin/rules";
import { requireRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { formatOrderDate, parsePage } from "@/lib/orders/rules";
import { matchEveryWord, phoneMatches } from "@/lib/search";

export const metadata: Metadata = { title: "Users" };

const PAGE_SIZE = 50;
const ROLES = Object.values(Role);

/** Read-only user directory (roles change only through vendor approval). */
export default function AdminUsersPage({ searchParams }: PageProps<"/admin/users">) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <h1 className="font-heading text-3xl font-bold tracking-tight">Users</h1>
      <Suspense fallback={<p className="mt-8 text-muted-foreground">Loading…</p>}>
        <Users searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Users({ searchParams }: { searchParams: PageProps<"/admin/users">["searchParams"] }) {
  await requireRole(["ADMIN"], "/admin/users");
  const params = await searchParams;
  const q = parseSearch(params.q);
  const role = parseOption(params.role, ROLES);
  const page = parsePage(params.page);

  const where: Prisma.UserWhereInput = {
    ...(role ? { role } : {}),
    ...(q
      ? {
          AND: matchEveryWord<Prisma.UserWhereInput>(q, (contains) => [
            { email: contains },
            { name: contains },
            ...phoneMatches(contains).map((phone) => ({ phone })),
          ]),
        }
      : {}),
  };
  const [total, users] = await Promise.all([
    db.user.count({ where }),
    db.user.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        createdAt: true,
        vendor: { select: { id: true, shopName: true, status: true } },
        _count: { select: { orders: true } },
      },
    }),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const link = (p: number) =>
    `/admin/users?${new URLSearchParams({ ...(q ? { q } : {}), ...(role ? { role } : {}), page: String(p) })}`;

  return (
    <>
      <form className="mt-6 flex flex-wrap items-center gap-3" role="search">
        <label htmlFor="q" className="sr-only">
          Search users
        </label>
        <input
          id="q"
          name="q"
          defaultValue={q}
          placeholder="Email, name or phone"
          className="h-8 min-w-0 flex-1 rounded-lg border border-input bg-transparent px-2.5 text-sm dark:bg-input/30"
        />
        <label htmlFor="role" className="sr-only">
          Role
        </label>
        <select
          id="role"
          name="role"
          defaultValue={role ?? ""}
          className="h-8 rounded-lg border border-input bg-transparent px-2 text-sm dark:bg-input/30"
        >
          <option value="">Any role</option>
          {ROLES.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
        <button type="submit" className="rounded-lg border border-border px-3 py-1 text-sm hover:bg-muted">
          Filter
        </button>
      </form>
      <p className="mt-4 text-sm text-muted-foreground">
        {total} {total === 1 ? "user" : "users"}
      </p>
      {users.length === 0 ? (
        <p className="mt-8 text-muted-foreground">No users match.</p>
      ) : (
        <ul className="mt-4 divide-y divide-border rounded-xl border border-border">
          {users.map((u) => (
            <li key={u.id} className="flex flex-col gap-1 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="truncate font-medium">{u.name ?? u.email ?? u.id}</p>
                <p className="truncate text-sm text-muted-foreground">
                  {u.email ?? "no email"}
                  {u.phone && ` · ${u.phone}`}
                </p>
              </div>
              <p className="text-sm text-muted-foreground sm:text-right">
                <span className={u.role === "ADMIN" ? "text-neon-pink" : u.role === "VENDOR" ? "text-neon-cyan" : ""}>
                  {u.role}
                </span>
                {u.vendor && (
                  <>
                    {" · "}
                    <Link href={`/admin/vendors/${u.vendor.id}`} className="hover:text-foreground">
                      {u.vendor.shopName} ({u.vendor.status.toLowerCase()})
                    </Link>
                  </>
                )}
                {" · "}
                {u._count.orders} {u._count.orders === 1 ? "order" : "orders"} · joined {formatOrderDate(u.createdAt)}
              </p>
            </li>
          ))}
        </ul>
      )}
      {pages > 1 && (
        <nav aria-label="Pages" className="mt-6 flex items-center gap-4 text-sm">
          {page > 1 && <Link href={link(page - 1)} className="text-neon-cyan hover:underline">← Previous</Link>}
          <span className="text-muted-foreground">
            Page {page} of {pages}
          </span>
          {page < pages && <Link href={link(page + 1)} className="text-neon-cyan hover:underline">Next →</Link>}
        </nav>
      )}
    </>
  );
}
