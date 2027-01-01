import { createHash } from "node:crypto";
import { beforeEach, expect, it, vi } from "vitest";

/** Accepting the seller terms (MP-01) on a real Postgres database. */
vi.mock("server-only", () => ({}));
vi.mock("@/lib/uploads/stored-size", () => ({ hasOversizedUpload: async () => false })); // would ask Cloudinary
vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("next/server", () => ({ after: vi.fn(), connection: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/auth", () => ({ unstable_update: vi.fn() }));
type User = { id: string; name: string | null; email: string | null; role: "CUSTOMER" | "VENDOR" | "ADMIN" };
let user: User;
vi.mock("@/lib/auth/guards", () => ({
  requireUser: async () => user,
  requireRole: async (roles: string[]) => {
    if (!roles.includes(user.role)) throw new Error("FORBIDDEN");
    return user;
  },
}));

const { db } = await import("@/lib/db");
const { acceptSellerTerms, submitVendorApplication } = await import("@/lib/vendors/actions");
const { SELLER_TERMS_VERSION } = await import("@/lib/policies/rules");

const terms = (version?: string) => {
  const fd = new FormData();
  if (version) fd.set("sellerTerms", version);
  return fd;
};

/** A complete application with a genuinely signed document. */
const application = (version?: string) => {
  const fd = terms(version);
  const publicId = `acyncravers/vendor-applications/${user.id}/nic`;
  const signature = createHash("sha1").update(`public_id=${publicId}&version=1secret`).digest("hex");
  const fields = {
    shopName: "Alpha",
    phone: "0771234567",
    nicNumber: "901234567V",
    bankName: "Bank",
    bankBranch: "Colombo",
    bankAccountName: "A Perera",
    bankAccountNumber: "0012345678",
    documents: JSON.stringify([{ publicId, version: 1, format: "jpg", signature }]),
  };
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
};

beforeEach(async () => {
  vi.stubEnv("CLOUDINARY_CLOUD_NAME", "demo");
  vi.stubEnv("CLOUDINARY_API_KEY", "123");
  vi.stubEnv("CLOUDINARY_API_SECRET", "secret");
  const tables = await db.$queryRaw<{ tablename: string }[]>`SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  await db.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(", ")} CASCADE`);
  user = await db.user.create({ data: { email: "shop@example.com" }, select: { id: true, name: true, email: true, role: true } });
});

const rows = () => db.sellerTermsAcceptance.findMany({ orderBy: { acceptedAt: "asc" } });

it("an application needs the current terms, and saves the version and time", async () => {
  for (const version of [undefined, "draft-0"]) {
    expect((await submitVendorApplication(undefined, application(version)))?.error).toMatch(/seller terms/);
  }
  expect(await db.vendor.count()).toBe(0);
  expect(await submitVendorApplication(undefined, application(SELLER_TERMS_VERSION))).toEqual({ ok: true });
  const [row] = await rows();
  expect(row.version).toBe(SELLER_TERMS_VERSION);
  expect(Math.abs(Date.now() - row.acceptedAt.getTime())).toBeLessThan(60_000);

  // Applying again after a rejection keeps the first acceptance.
  await db.vendor.updateMany({ data: { status: "REJECTED" } });
  expect(await submitVendorApplication(undefined, application(SELLER_TERMS_VERSION))).toEqual({ ok: true });
  expect(await rows()).toEqual([row]);
});

it("an existing shop accepts once per version, even on a double click", async () => {
  await db.vendor.create({ data: { userId: user.id, shopName: "Alpha", slug: "alpha", status: "APPROVED", termsAccepted: { create: { version: "older" } } } });
  await expect(acceptSellerTerms(undefined, terms(SELLER_TERMS_VERSION))).rejects.toThrow("FORBIDDEN");
  user = { ...user, role: "VENDOR" };
  expect((await acceptSellerTerms(undefined, terms("older")))?.error).toMatch(/seller terms/);
  const both = await Promise.all([1, 2].map(() => acceptSellerTerms(undefined, terms(SELLER_TERMS_VERSION))));
  expect(both).toEqual([{ ok: true }, { ok: true }]);
  expect((await rows()).map((r) => r.version)).toEqual(["older", SELLER_TERMS_VERSION]);
});
